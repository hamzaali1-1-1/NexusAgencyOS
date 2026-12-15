import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';

let mongod;
let server;
let api;

before(async () => {
  process.env.JWT_SECRET = 'test-only-secret-with-at-least-32-characters';
  process.env.JWT_EXPIRES_IN = '5m';
  mongod = await MongoMemoryServer.create();
  await connectDB(mongod.getUri());
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  api = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

async function request(path, { method = 'GET', body, cookie, origin } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
      ...(origin ? { origin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = response.headers.get('content-type')?.includes('application/json')
    ? await response.json()
    : null;
  return {
    response,
    data,
    cookie: response.headers.get('set-cookie')?.split(';')[0],
  };
}

test('bootstraps one manager and enforces session roles and client data scope', async () => {
  const setup = await request('/auth/setup-status');
  assert.equal(setup.data.setupRequired, true);

  const signup = await request('/auth/signup', {
    method: 'POST',
    body: { name: 'Owner', email: 'owner@example.test', password: 'strong-password-123' },
  });
  assert.equal(signup.response.status, 201);
  assert.equal(signup.data.user.role, 'admin');
  assert.equal(signup.data.token, undefined);
  assert.match(signup.response.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(signup.response.headers.get('set-cookie'), /SameSite=Lax/i);
  const managerCookie = signup.cookie;

  const duplicateSetup = await request('/auth/signup', {
    method: 'POST',
    body: { name: 'Other', email: 'other@example.test', password: 'strong-password-123' },
  });
  assert.equal(duplicateSetup.response.status, 403);
  assert.equal((await request('/auth/me', { cookie: managerCookie })).data.user.role, 'admin');
  const rejectedOrigin = await request('/auth/login', {
    method: 'POST',
    origin: 'https://untrusted.example',
    body: { email: 'owner@example.test', password: 'strong-password-123' },
  });
  assert.equal(rejectedOrigin.response.status, 403);

  const clientOne = await request('/clients', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Client One', company: 'One Co', email: 'one@example.test' },
  });
  const clientTwo = await request('/clients', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Client Two', company: 'Two Co', email: 'two@example.test' },
  });
  const existingClientPassword = 'existing-client-password';
  await User.create({
    name: 'Existing Client',
    email: 'two@example.test',
    passwordHash: await bcrypt.hash(existingClientPassword, 12),
    role: 'client',
  });
  const linkedPortal = await request(`/users/clients/${clientTwo.data.client._id}/portal`, {
    method: 'POST',
    cookie: managerCookie,
    body: {},
  });
  assert.equal(linkedPortal.response.status, 200);
  assert.equal(linkedPortal.data.linkedExisting, true);
  assert.equal(linkedPortal.data.user.clientId, clientTwo.data.client._id);
  assert.equal(linkedPortal.data.temporaryPassword, undefined);
  const linkedClientLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'two@example.test', password: existingClientPassword },
  });
  const linkedClientRecords = await request('/clients', { cookie: linkedClientLogin.cookie });
  assert.deepEqual(linkedClientRecords.data.clients.map((client) => String(client._id)), [String(clientTwo.data.client._id)]);
  const conflictingClient = await request('/clients', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Owner Contact', company: 'Conflict Co', email: 'owner@example.test' },
  });
  const rejectedPortal = await request(`/users/clients/${conflictingClient.data.client._id}/portal`, {
    method: 'POST',
    cookie: managerCookie,
    body: {},
  });
  assert.equal(rejectedPortal.response.status, 409);
  assert.match(rejectedPortal.data.message, /unique email/i);

  const ownProject = await request('/projects', {
    method: 'POST',
    cookie: managerCookie,
    body: { clientId: clientOne.data.client._id, title: 'Private project' },
  });
  await request('/projects', {
    method: 'POST',
    cookie: managerCookie,
    body: { clientId: clientTwo.data.client._id, title: 'Other project' },
  });
  const portal = await request(`/users/clients/${clientOne.data.client._id}/portal`, {
    method: 'POST',
    cookie: managerCookie,
    body: {},
  });
  const clientLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'one@example.test', password: portal.data.temporaryPassword },
  });
  const clientProjects = await request('/projects', { cookie: clientLogin.cookie });
  assert.equal(clientProjects.data.projects.length, 1);
  assert.equal(String(clientProjects.data.projects[0]._id), String(ownProject.data.project._id));
  assert.equal(clientProjects.data.projects[0].members, undefined);
  const deniedProject = await request('/projects', {
    method: 'POST',
    cookie: clientLogin.cookie,
    body: { clientId: clientOne.data.client._id, title: 'Forbidden' },
  });
  assert.equal(deniedProject.response.status, 403);

  const member = await request('/users/team', {
    method: 'POST',
    cookie: managerCookie,
    body: { name: 'Member', email: 'member@example.test', password: 'member-password-123' },
  });
  assert.equal(member.data.user.role, 'member');
  const memberLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'member@example.test', password: 'member-password-123' },
  });
  const deniedUnassignedTime = await request('/timelogs', {
    method: 'POST',
    cookie: memberLogin.cookie,
    body: { projectId: ownProject.data.project._id, hours: 1, date: '2026-12-11' },
  });
  assert.equal(deniedUnassignedTime.response.status, 403);
  const assignedProject = await request(`/projects/${ownProject.data.project._id}/members`, {
    method: 'PATCH',
    cookie: managerCookie,
    body: { memberIds: [member.data.user._id] },
  });
  assert.equal(assignedProject.response.status, 200);
  const memberProjects = await request('/projects', { cookie: memberLogin.cookie });
  assert.equal(memberProjects.data.projects.length, 1);
  assert.equal(memberProjects.data.projects[0]._id, ownProject.data.project._id);
  const task = await request('/tasks', {
    method: 'POST',
    cookie: managerCookie,
    body: { title: 'Prepare launch assets', description: 'Internal details', projectId: ownProject.data.project._id, assigneeId: member.data.user._id, priority: 'high', estimatedHours: 3 },
  });
  assert.equal(task.response.status, 201);
  const memberTasks = await request('/tasks', { cookie: memberLogin.cookie });
  assert.equal(memberTasks.data.tasks.length, 1);
  assert.equal(memberTasks.data.tasks[0].assignee.name, 'Member');
  const memberTaskUpdate = await request(`/tasks/${task.data.task._id}`, { method: 'PATCH', cookie: memberLogin.cookie, body: { status: 'in_progress' } });
  assert.equal(memberTaskUpdate.response.status, 200);
  const memberTaskEditDenied = await request(`/tasks/${task.data.task._id}`, { method: 'PATCH', cookie: memberLogin.cookie, body: { title: 'Changed title', status: 'completed' } });
  assert.equal(memberTaskEditDenied.response.status, 403);
  const clientTasks = await request('/tasks', { cookie: clientLogin.cookie });
  assert.equal(clientTasks.data.tasks.length, 1);
  assert.equal(clientTasks.data.tasks[0].description, undefined);
  assert.equal(clientTasks.data.tasks[0].assignee, undefined);
  const memberSearch = await request('/search?q=launch', { cookie: memberLogin.cookie });
  assert.equal(memberSearch.data.results.some((result) => result.type === 'task' && result.label === 'Prepare launch assets'), true);
  const deniedClientTaskCreate = await request('/tasks', { method: 'POST', cookie: clientLogin.cookie, body: { title: 'Nope', projectId: ownProject.data.project._id } });
  assert.equal(deniedClientTaskCreate.response.status, 403);
  const defaultSettings = await request('/settings', { cookie: managerCookie });
  assert.equal(defaultSettings.data.settings.currency, 'USD');
  const deniedSettingsUpdate = await request('/settings', {
    method: 'PUT',
    cookie: clientLogin.cookie,
    body: { workspaceName: 'Client Override', currency: 'USD', timezone: 'UTC' },
  });
  assert.equal(deniedSettingsUpdate.response.status, 403);
  const savedSettings = await request('/settings', {
    method: 'PUT',
    cookie: managerCookie,
    body: { workspaceName: 'Nexus Pakistan', currency: 'PKR', timezone: 'Asia/Karachi' },
  });
  assert.equal(savedSettings.data.settings.currency, 'PKR');
  assert.equal(savedSettings.data.settings.timezone, 'Asia/Karachi');
  const invalidTimezone = await request('/settings', {
    method: 'PUT',
    cookie: managerCookie,
    body: { workspaceName: 'Nexus Pakistan', currency: 'PKR', timezone: 'Not/A_Timezone' },
  });
  assert.equal(invalidTimezone.response.status, 400);
  const firstRetainer = await request('/retainers', {
    method: 'POST',
    cookie: managerCookie,
    body: { clientId: clientOne.data.client._id, monthlyHours: 40, hourlyRate: 100, active: true },
  });
  assert.equal(firstRetainer.response.status, 201);
  const timeLog = await request('/timelogs', {
    method: 'POST',
    cookie: memberLogin.cookie,
    body: { projectId: ownProject.data.project._id, hours: 2, date: '2026-12-11', note: 'Design work' },
  });
  assert.equal(timeLog.response.status, 201);
  assert.equal(timeLog.data.timeLog.hourlyRateSnapshot, undefined);
  const memberRetainers = await request('/retainers', { cookie: memberLogin.cookie });
  assert.equal(memberRetainers.data.retainers[0].hourlyRate, undefined);
  const nonBillableLog = await request('/timelogs', {
    method: 'POST', cookie: memberLogin.cookie,
    body: { projectId: ownProject.data.project._id, hours: 4, date: '2026-12-11', note: 'Internal admin', billable: false },
  });
  assert.equal(nonBillableLog.response.status, 201);
  assert.equal(nonBillableLog.data.timeLog.hourlyRateSnapshot, undefined);
  const memberUsage = await request(`/retainers/usage/${clientOne.data.client._id}?month=2026-12`, { cookie: memberLogin.cookie });
  assert.equal(memberUsage.data.used, 2);
  assert.equal(memberUsage.data.hourlyRate, undefined);
  const updatedRetainer = await request('/retainers', {
    method: 'POST',
    cookie: managerCookie,
    body: { clientId: clientOne.data.client._id, monthlyHours: 40, hourlyRate: 200, active: true },
  });
  assert.equal(updatedRetainer.response.status, 201);
  const lockedCurrency = await request('/settings', {
    method: 'PUT',
    cookie: managerCookie,
    body: { workspaceName: 'Nexus Pakistan', currency: 'USD', timezone: 'UTC' },
  });
  assert.equal(lockedCurrency.response.status, 409);
  const clientLogs = await request('/timelogs', { cookie: clientLogin.cookie });
  assert.equal(clientLogs.data.timeLogs.length, 2);
  assert.equal(clientLogs.data.timeLogs[0].user.email, undefined);
  assert.equal(clientLogs.data.timeLogs[0].user.role, undefined);
  assert.equal(clientLogs.data.timeLogs[0].hourlyRateSnapshot, undefined);

  const archiveClient = await request(`/clients/${clientOne.data.client._id}/archive`, {
    method: 'PATCH',
    cookie: managerCookie,
    body: {},
  });
  assert.equal(archiveClient.data.client.archived, true);
  const activeClients = await request('/clients', { cookie: managerCookie });
  assert.equal(activeClients.data.clients.some((client) => client._id === clientOne.data.client._id), false);
  const historicalProjects = await request('/projects', { cookie: managerCookie });
  assert.equal(historicalProjects.data.projects.some((project) => project._id === ownProject.data.project._id), true);
  const archivedClients = await request('/clients?includeArchived=true', { cookie: managerCookie });
  assert.equal(archivedClients.data.clients.some((client) => client._id === clientOne.data.client._id), true);
  const restoredClient = await request(`/clients/${clientOne.data.client._id}/restore`, {
    method: 'PATCH',
    cookie: managerCookie,
    body: {},
  });
  assert.equal(restoredClient.data.client.archived, false);

  const profile = await request('/auth/profile', {
    method: 'PATCH',
    cookie: managerCookie,
    body: { name: 'Workspace Owner' },
  });
  assert.equal(profile.data.user.name, 'Workspace Owner');
  const incorrectPassword = await request('/auth/password', {
    method: 'PUT',
    cookie: managerCookie,
    body: { currentPassword: 'wrong-password', newPassword: 'a-new-strong-password' },
  });
  assert.equal(incorrectPassword.response.status, 401);
  const passwordChange = await request('/auth/password', {
    method: 'PUT',
    cookie: managerCookie,
    body: { currentPassword: 'strong-password-123', newPassword: 'a-new-strong-password' },
  });
  assert.equal(passwordChange.response.status, 200);
  assert.equal((await request('/auth/me', { cookie: managerCookie })).response.status, 401);
  assert.equal((await request('/auth/me', { cookie: passwordChange.cookie })).data.user.name, 'Workspace Owner');
  const newPasswordLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'owner@example.test', password: 'a-new-strong-password' },
  });
  assert.equal(newPasswordLogin.response.status, 200);
  const logoutAll = await request('/auth/logout-all', {
    method: 'POST',
    cookie: passwordChange.cookie,
    body: {},
  });
  assert.equal(logoutAll.response.status, 200);
  assert.equal((await request('/auth/me', { cookie: newPasswordLogin.cookie })).response.status, 401);
  const freshLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'owner@example.test', password: 'a-new-strong-password' },
  });

  const generatedInvoice = await request('/invoices/generate', {
    method: 'POST',
    cookie: freshLogin.cookie,
    body: {
      clientId: clientOne.data.client._id,
      periodStart: '2026-12-11',
      periodEnd: '2026-12-11',
    },
  });
  assert.equal(generatedInvoice.response.status, 201);
  assert.equal(generatedInvoice.data.invoice.currency, 'PKR');
  assert.equal(generatedInvoice.data.invoice.workspaceName, 'Nexus Pakistan');
  assert.equal(generatedInvoice.data.invoice.items[0].rate, 100);
  assert.equal(generatedInvoice.data.invoice.items[0].amount, 200);
  const markInvoiceSent = await request(`/invoices/${generatedInvoice.data.invoice._id}/status`, { method: 'PATCH', cookie: freshLogin.cookie, body: { status: 'sent' } });
  assert.equal(markInvoiceSent.response.status, 200);
  const partialPayment = await request(`/invoices/${generatedInvoice.data.invoice._id}/payments`, { method: 'POST', cookie: freshLogin.cookie, body: { amount: 50, method: 'bank_transfer', reference: 'TX-1' } });
  assert.equal(partialPayment.response.status, 200);
  assert.equal(partialPayment.data.invoice.status, 'partially_paid');
  assert.equal(partialPayment.data.invoice.amountPaid, 50);
  const completePayment = await request(`/invoices/${generatedInvoice.data.invoice._id}/payments`, { method: 'POST', cookie: freshLogin.cookie, body: { amount: 150, method: 'cash' } });
  assert.equal(completePayment.response.status, 200);
  assert.equal(completePayment.data.invoice.status, 'paid');
  assert.equal(completePayment.data.invoice.payments.length, 2);
  const excessPayment = await request(`/invoices/${generatedInvoice.data.invoice._id}/payments`, { method: 'POST', cookie: freshLogin.cookie, body: { amount: 1 } });
  assert.equal(excessPayment.response.status, 409);
  const rejectedCurrencyChange = await request('/settings', {
    method: 'PUT',
    cookie: freshLogin.cookie,
    body: { workspaceName: 'Nexus Pakistan', currency: 'USD', timezone: 'UTC' },
  });
  assert.equal(rejectedCurrencyChange.response.status, 409);

  const deactivateMember = await request(`/users/${member.data.user._id}/status`, {
    method: 'PATCH',
    cookie: passwordChange.cookie,
    body: { active: false },
  });
  assert.equal(deactivateMember.data.user.active, false);
  assert.equal((await request('/auth/me', { cookie: memberLogin.cookie })).response.status, 401);
  const inactiveLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'member@example.test', password: 'member-password-123' },
  });
  assert.equal(inactiveLogin.response.status, 401);
  const activateMember = await request(`/users/${member.data.user._id}/status`, {
    method: 'PATCH',
    cookie: passwordChange.cookie,
    body: { active: true },
  });
  assert.equal(activateMember.data.user.active, true);
  const reactivatedLogin = await request('/auth/login', {
    method: 'POST',
    body: { email: 'member@example.test', password: 'member-password-123' },
  });
  assert.equal(reactivatedLogin.response.status, 200);
  const deactivateAdmin = await request(`/users/${signup.data.user._id}/status`, {
    method: 'PATCH',
    cookie: passwordChange.cookie,
    body: { active: false },
  });
  assert.equal(deactivateAdmin.response.status, 403);

  const logout = await request('/auth/logout', { method: 'POST', cookie: freshLogin.cookie, body: {} });
  assert.equal((await request('/auth/me', { cookie: logout.cookie })).response.status, 401);
});

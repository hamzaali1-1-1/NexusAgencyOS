import { WorkspaceSettings } from '../models/WorkspaceSettings.js';
import { Invoice } from '../models/Invoice.js';
import { Retainer } from '../models/Retainer.js';

const CURRENCIES = ['USD', 'PKR', 'GBP', 'EUR'];

export async function getWorkspaceSettings(_req, res, next) {
  try {
    const settings = await WorkspaceSettings.findByIdAndUpdate(
      'workspace',
      { $setOnInsert: {} },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
    );
    return res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

export async function updateWorkspaceSettings(req, res, next) {
  try {
    const { workspaceName, currency, timezone } = req.body || {};
    if (typeof workspaceName !== 'string' || !workspaceName.trim() || workspaceName.trim().length > 80) {
      return res.status(400).json({ success: false, message: 'Workspace name must be between 1 and 80 characters' });
    }
    if (!CURRENCIES.includes(currency)) {
      return res.status(400).json({ success: false, message: 'Choose a supported currency' });
    }
    if (typeof timezone !== 'string' || !timezone.trim() || timezone.length > 100) {
      return res.status(400).json({ success: false, message: 'A valid timezone is required' });
    }
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format();
    } catch {
      return res.status(400).json({ success: false, message: 'Choose a valid timezone' });
    }

    const currentSettings = await WorkspaceSettings.findById('workspace').lean();
    const currentCurrency = currentSettings?.currency || 'USD';
    const hasFinancialRecords = await Invoice.exists({}) || await Retainer.exists({});
    if (currentCurrency !== currency && hasFinancialRecords) {
      return res.status(409).json({
        success: false,
        message: 'Currency cannot be changed after retainers or invoices have been created. Existing financial records are not converted.',
      });
    }

    const settings = await WorkspaceSettings.findByIdAndUpdate(
      'workspace',
      { $set: { workspaceName: workspaceName.trim(), currency, timezone } },
      { returnDocument: 'after', upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
}

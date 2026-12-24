import { useState, type FormEvent } from 'react';
import { CalendarClock, Database, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import type { AppDataSnapshot, AppUser } from '../types/models';
import { formatDateTime, formatINR } from '../lib/format';
import { resetSandboxData, updateSettings } from '../lib/dataService';
import { isFirebaseConfigured } from '../lib/firebase';

interface SettingsPageProps {
  user: AppUser;
  data: AppDataSnapshot;
  onOpenAutoDue: () => void;
  onToast: (msg: string) => void;
}

export function SettingsPage({ user, data, onOpenAutoDue, onToast }: SettingsPageProps) {
  const [centreName, setCentreName] = useState(data.settings.centreName);
  const [tagline, setTagline] = useState(data.settings.tagline);
  const [globalFee, setGlobalFee] = useState(String(data.settings.globalMonthlyFeeDefault));
  const [dueDay, setDueDay] = useState(String(data.settings.dueDayOfMonth));
  const [phone, setPhone] = useState(data.settings.contactPhone);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateSettings({
        centreName: centreName.trim() || 'Rising Coaching Centre',
        tagline: tagline.trim(),
        globalMonthlyFeeDefault: Number(globalFee) || 1200,
        dueDayOfMonth: Math.min(28, Math.max(1, Number(dueDay) || 10)),
        contactPhone: phone.trim()
      });
      onToast('Centre settings updated');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="page-header">
        <div>
          <h1 id="page-heading" tabIndex={-1}>Settings &amp; Automation</h1>
          <p>Global billing defaults, automatic monthly due scheduler logs, and connection status.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={onOpenAutoDue}>
          <CalendarClock size={16} />
          Run Monthly Dues
        </button>
      </section>

      <div className="split-layout">
        <form className="glass-card" onSubmit={handleSave}>
          <h2 style={{ fontSize: '1.05rem', marginBottom: '1rem' }}>Centre Configuration</h2>
          <div className="field">
            <label htmlFor="s-name">Coaching Centre Name</label>
            <input id="s-name" className="input" value={centreName} onChange={(e) => setCentreName(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="s-tagline">Tagline</label>
            <input id="s-tagline" className="input" value={tagline} onChange={(e) => setTagline(e.target.value)} />
          </div>
          <div className="form-row form-row-2">
            <div className="field">
              <label htmlFor="s-fee">Global Fallback Monthly Fee (₹)</label>
              <input id="s-fee" type="number" min="0" className="input tabular" value={globalFee} onChange={(e) => setGlobalFee(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="s-day">Monthly Due Day (1–28)</label>
              <input id="s-day" type="number" min="1" max="28" className="input tabular" value={dueDay} onChange={(e) => setDueDay(e.target.value)} required />
            </div>
          </div>
          <div className="field">
            <label htmlFor="s-phone">Support Phone</label>
            <input id="s-phone" type="tel" className="input tabular" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving || user.role !== 'ceo'}>
            <Save size={15} />
            {saving ? 'Saving…' : 'Save Settings'}
          </button>
        </form>

        <div className="list-stack">
          <section className="glass-card">
            <div className="flex-row" style={{ marginBottom: '0.5rem' }}>
              <Database size={18} style={{ color: 'var(--accent)' }} />
              <h2 style={{ fontSize: '1.02rem' }}>Backend Sync Mode</h2>
            </div>
            <span className={`badge ${isFirebaseConfigured ? 'badge-success' : 'badge-info'}`} style={{ marginBottom: '0.6rem' }}>
              <ShieldCheck size={13} />
              {isFirebaseConfigured ? 'Live Cloud Sync Connected' : 'Local Interactive Sandbox'}
            </span>
            <p className="record-meta" style={{ lineHeight: 1.55 }}>
              {isFirebaseConfigured
                ? 'Connected to live database with real-time updates, role-based security rules, and scheduled monthly auto-due generation.'
                : 'Running with full local persistence so you can test every role, branch soft-close, Edit Fee audit log, and auto-due run immediately. Add your .env Firebase keys to go live.'}
            </p>
            {!isFirebaseConfigured && (
              <button
                type="button"
                className="btn btn-glass btn-sm"
                style={{ marginTop: '0.85rem' }}
                onClick={() => {
                  resetSandboxData();
                  onToast('Sandbox sample data reset to defaults');
                }}
              >
                <RotateCcw size={14} />
                Reset Demo Data
              </button>
            )}
          </section>

          <section className="glass-card">
            <div className="flex-row" style={{ marginBottom: '0.65rem' }}>
              <CalendarClock size={18} style={{ color: 'var(--accent)' }} />
              <h2 style={{ fontSize: '1.02rem' }}>Auto-Due Run History</h2>
            </div>
            <div className="list-stack">
              {data.dueGenerationLogs.length === 0 ? (
                <p className="record-meta">No auto-due runs logged yet.</p>
              ) : (
                data.dueGenerationLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="glass-subcard">
                    <div className="flex-between">
                      <strong>{log.month}</strong>
                      <span className="badge badge-accent">{log.triggerType}</span>
                    </div>
                    <div className="record-meta" style={{ marginTop: 4 }}>
                      Generated {log.generatedCount} ({formatINR(log.totalAmountGenerated)}) · Skipped {log.skippedExistingCount} existing, {log.skippedClosedBranchCount} closed
                    </div>
                    <div className="record-meta">{formatDateTime(log.executedAt)}</div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

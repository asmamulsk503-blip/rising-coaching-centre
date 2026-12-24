import { Instagram, Phone, Code2 } from 'lucide-react';

export function DeveloperWatermark() {
  return (
    <footer className="watermark-bar" aria-label="Contact Developer">
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}>
        <Code2 size={13} aria-hidden="true" style={{ color: 'var(--accent)' }} />
        <span>Developed by:</span>
        <strong style={{ color: 'var(--text-primary)' }}>Asmamul Sk</strong>
      </span>
      <span className="watermark-sep" aria-hidden="true">•</span>
      <a className="watermark-link" href="tel:9749949417">
        <Phone size={12} aria-hidden="true" />
        <span>9749949417</span>
      </a>
      <span className="watermark-sep" aria-hidden="true">•</span>
      <a
        className="watermark-link"
        href="https://instagram.com/asmamul.07"
        target="_blank"
        rel="noopener noreferrer"
      >
        <Instagram size={12} aria-hidden="true" />
        <span>@asmamul.07</span>
      </a>
    </footer>
  );
}

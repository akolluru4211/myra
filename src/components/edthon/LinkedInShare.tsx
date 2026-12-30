'use client';

import { useId, useState } from 'react';
import { linkedInShareUrl } from '@/lib/edthon-career/sharing';
import styles from './credentials.module.css';

export default function LinkedInShare({ caption, publicUrl }: { caption: string; publicUrl?: string }) {
  const id = useId();
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(caption);
      setStatus('Caption copied. Paste it into your LinkedIn post.');
    } catch {
      setStatus('Copy the caption from the box, then open LinkedIn.');
    }
  }
  return <details className={styles.share}>
    <summary>Share on LinkedIn</summary>
    <label htmlFor={id}>Your caption</label>
    <textarea id={id} readOnly value={caption} rows={6} />
    <div className={styles.actions}>
      <button type="button" onClick={copy}>Copy caption</button>
      <a href={linkedInShareUrl(publicUrl)} target="_blank" rel="noopener noreferrer" onClick={() => { void copy(); }}>Copy caption &amp; open LinkedIn ↗</a>
    </div>
    <p>Paste the caption and attach your downloaded certificate or passport. Review the audience before posting. Nothing is published automatically.</p>
    <p role="status" aria-live="polite">{status}</p>
  </details>;
}

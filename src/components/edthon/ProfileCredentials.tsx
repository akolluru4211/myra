'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import LinkedInShare from './LinkedInShare';
import { certificateCaption } from '@/lib/edthon-career/sharing';
import styles from './credentials.module.css';

type Credential = { memberId: string; event: string; team: string; award: string | null; passportId: string | null; passportVersion: number | null };
export function CredentialRecords({ records }: { records: Credential[] }) {
  return <>{records.map(record => <article key={record.memberId}>
    <h3>{record.event}</h3><p>{record.team || 'Solo participant'}</p>
    <div className={styles.actions}>
      {record.award && <a href={'/api/edthon/certificate?member=' + record.memberId}>Download {record.award === 'winner' ? 'winner' : 'participation'} certificate</a>}
      {record.passportId && <a href={'/api/edthon/career?issue=' + record.passportId}>Download Career Passport · v{record.passportVersion}</a>}
    </div>
    {record.award && <LinkedInShare caption={certificateCaption(record.event, record.award)} />}
  </article>)}</>;
}
export default function ProfileCredentials({ userId }: { userId?: string }) {
  const [records, setRecords] = useState<Credential[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!userId) { setRecords([]); return; }
    const controller = new AbortController();
    setState('loading'); setRecords([]);
    const timeout = setTimeout(() => { controller.abort(); setState('error'); }, 15000);
    fetch('/api/profile/edthon-credentials', { credentials: 'include', signal: controller.signal })
      .then(async response => { if (!response.ok) throw Error(); return response.json(); })
      .then(data => {
        if (!Array.isArray(data.credentials)) throw Error('Invalid credentials response');
        if (!controller.signal.aborted) { setRecords(data.credentials); setState('ready'); }
      })
      .catch(() => { if (!controller.signal.aborted) setState('error'); })
      .finally(() => clearTimeout(timeout));
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [userId, attempt]);
  if (!userId) return <section className={styles.credentials}><p>Sign in to see your EdThon credentials.</p></section>;
  return <section className={styles.credentials} aria-labelledby="edthon-credentials-title">
    <div><h2 id="edthon-credentials-title">EdThon credentials</h2><p>Your organiser-issued certificates and Career Passports. Private until you choose to share.</p></div>
    {state === 'loading' && <p role="status">Loading your credentials…</p>}
    {state === 'error' && <div role="alert"><p>Could not load your credentials.</p><button type="button" onClick={() => setAttempt(n => n + 1)}>Retry credentials</button></div>}
    {state === 'ready' && !records.length && <p>No issued EdThon credentials yet. They appear here after the organiser confirms your result.</p>}
    {state === 'ready' && <CredentialRecords records={records} />}
    <Link href="/ed-thon/career">My contribution &amp; passport sharing →</Link>
  </section>;
}

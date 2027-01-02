import { Lencana } from './ui.jsx';
import { STATUS_PENGAJUAN } from '../lib/format.js';

export default function LencanaStatus({ status }) {
  const s = STATUS_PENGAJUAN[status] ?? { label: status, warna: 'abu' };
  return <Lencana warna={s.warna}>{s.label}</Lencana>;
}

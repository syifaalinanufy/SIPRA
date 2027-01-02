export default function Logo({ terang = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className={`h-8 w-8 rounded-[7px] ${terang ? "ring-1 ring-white/25" : ""}`} />
      <span className="leading-tight">
        <span className={`block font-display text-[17px] font-bold ${terang ? 'text-white' : 'text-navy-600'}`}>SIPRA</span>
        <span className={`block text-[11.5px] ${terang ? 'text-[#c9d5e8]' : 'text-redup'}`}>Pemerintah Kota Pekanbaru</span>
      </span>
    </span>
  );
}

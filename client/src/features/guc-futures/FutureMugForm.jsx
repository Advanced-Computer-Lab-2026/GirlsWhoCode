import { useState } from 'react';
import classicMug from '../../assets/guc-futures/finished-mug-v2.png';
import snowmanMug from '../../assets/guc-futures/drinks/hot-chocolate-1.png';
import bearMug from '../../assets/guc-futures/drinks/hot-chocolate-3.png';

const designs = [
  { id: 'CLASSIC', label: 'Classic cocoa', image: classicMug },
  { id: 'SNOWMAN', label: 'Snowman', image: snowmanMug },
  { id: 'BEAR', label: 'Winter bear', image: bearMug },
];

export default function FutureMugForm({ mug, onSave, busy, saveLabel = 'Save mug' }) {
  const [name, setName] = useState(mug?.name ?? '');
  const [design, setDesign] = useState(mug?.design ?? 'CLASSIC');
  const preview = designs.find((item) => item.id === design) ?? designs[0];

  return (
    <form
      className="gf-readable-font mx-auto mt-6 grid w-full max-w-3xl items-center gap-5 border-2 border-[#6d4432] bg-[#fff6e4] p-4 text-left shadow-[4px_4px_0_#6d4432] sm:grid-cols-2 sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ name: name.trim(), design });
      }}
    >
      <figure className="min-w-0 text-center">
        <img className="mx-auto h-48 w-full object-contain sm:h-64" src={preview.image} alt={`${preview.label} mug preview`} />
        <figcaption className="mx-auto mt-2 w-fit max-w-full break-words border border-[#c9a57a] bg-[#fffdf7] px-4 py-1.5 font-bold text-[#503625]">
          {name.trim() || 'My future mug'}
        </figcaption>
      </figure>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <legend className="font-bold text-[#503625]">Make it yours</legend>
        <label className="block text-sm font-semibold text-[#503625]">
          Mug name <span className="font-normal">(optional)</span>
          <input
            className="mt-1 block w-full border-2 border-[#c9a57a] bg-white px-3 py-2"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={36}
          />
        </label>
        <fieldset className="text-sm text-[#503625]">
          <legend className="mb-1 font-semibold">Mug design</legend>
          <div className="flex flex-wrap gap-2">
            {designs.map((item) => (
              <label key={item.id} className={`flex cursor-pointer items-center gap-1.5 border px-2.5 py-2 ${design === item.id ? 'border-[#6d4432] bg-[#f5dbad]' : 'border-[#c9a57a] bg-[#fffdf7]'}`}>
                <input type="radio" name="mugDesign" value={item.id} checked={design === item.id} onChange={() => setDesign(item.id)} />
                {item.label}
              </label>
            ))}
          </div>
        </fieldset>
        <button className="border-2 border-[#322118] bg-[#654431] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
          {busy ? 'Saving…' : saveLabel}
        </button>
      </fieldset>
    </form>
  );
}

'use client';

import { useSession } from './session-context';

export function LocationTabs({
  value,
  onChange,
}: {
  value: string;
  onChange: (id: string) => void;
}) {
  const { locations } = useSession();
  return (
    <fieldset className="flex rounded-md border border-stone-300 bg-white p-0.5">
      <legend className="sr-only">Location</legend>
      {locations.map((location) => (
        <label
          key={location.id}
          className="cursor-pointer rounded px-3 py-1.5 text-sm hover:text-beet has-checked:bg-crust has-checked:font-medium has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-beet"
        >
          <input
            type="radio"
            name="location"
            checked={value === location.id}
            onChange={() => onChange(location.id)}
            className="sr-only"
          />
          {location.name}
        </label>
      ))}
    </fieldset>
  );
}

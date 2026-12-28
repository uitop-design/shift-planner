import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <h1 className="text-3xl font-bold">Nothing on this shelf</h1>
      <p className="mt-2 text-stone-600">That page does not exist.</p>
      <Link href="/" className="mt-6 inline-block text-beet underline">
        Back to the start
      </Link>
    </div>
  );
}

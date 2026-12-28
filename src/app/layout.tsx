import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { SessionProvider } from '@/components/session-context';
import { Sidebar } from '@/components/sidebar';
import { prisma } from '@/lib/prisma';
import { Providers } from '@/lib/trpc';
import { today } from '@/server/clock';
import { getSession } from '@/server/session';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pennyloaf · Shift planner',
  description: 'Week schedule, staffing needs, swaps and time off for three bakery cafés',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { user, ...session } = await getSession(prisma, (await cookies()).toString());
  return (
    <html lang="en">
      <body className="min-h-screen">
        {user ? (
          <Providers>
            <SessionProvider value={{ ...session, user, today: today() }}>
              <div className="md:flex">
                <Sidebar />
                <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
                  <div className="mx-auto max-w-[1480px]">{children}</div>
                </main>
              </div>
            </SessionProvider>
          </Providers>
        ) : (
          <p className="py-24 text-center">
            The database is empty. Run <code className="font-mono">npm run db:seed</code> first.
          </p>
        )}
      </body>
    </html>
  );
}

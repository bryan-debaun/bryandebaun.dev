import RegisterForm from './RegisterForm';
import { firstParam, safeReturnTo } from '@/lib/return-to';

/**
 * `?next=` says where to go after signing in (#196). It comes from the URL, so
 * only a path on this site is kept; anything else goes home.
 */
export default async function Page({
    searchParams,
}: {
    searchParams?: Promise<{ next?: string | string[] }>;
} = {}) {
    const next = safeReturnTo(firstParam((await searchParams)?.next));
    return <RegisterForm next={next} />;
}

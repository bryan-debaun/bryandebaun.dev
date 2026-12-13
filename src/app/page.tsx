import HeroWolf from '@/components/home/HeroWolf';
import NowGrid from '@/components/home/NowGrid';
import { loadHomeData } from '@/lib/services/home';

// The Now grid reads articles, GitHub and the library: refresh it every ten
// minutes. Publishing an article revalidates '/' straight away.
export const revalidate = 600;

export default async function Home() {
    const data = await loadHomeData();
    return (
        <>
            <HeroWolf />
            <NowGrid data={data} />
        </>
    );
}

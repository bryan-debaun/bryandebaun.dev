'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { LumisonaTranslation } from '@/lib/lumisona/types';

/** How long typing has to pause before the text is sent. */
const PAUSE_MS = 250;

async function fetchTranslation(
    text: string,
    signal: AbortSignal,
): Promise<LumisonaTranslation> {
    const res = await fetch(`/api/lumisona?${new URLSearchParams({ text })}`, {
        signal,
    });
    if (!res.ok) throw new Error(`Translation failed (${res.status})`);
    return (await res.json()) as LumisonaTranslation;
}

/**
 * The translation of what's typed, following it as it changes. `first` is the
 * server's answer for the text the page starts with. While a new answer
 * loads, the last one stays.
 */
export function useTranslation(
    typed: string,
    first: { text: string; translation: LumisonaTranslation },
) {
    const [text, setText] = useState(typed);
    useEffect(() => {
        const timer = setTimeout(() => setText(typed.trim()), PAUSE_MS);
        return () => clearTimeout(timer);
    }, [typed]);

    return useQuery({
        queryKey: ['lumisona', text],
        queryFn: ({ signal }) => fetchTranslation(text, signal),
        initialData: text === first.text ? first.translation : undefined,
        placeholderData: keepPreviousData,
        enabled: text !== '',
        staleTime: Number.POSITIVE_INFINITY,
        retry: 1,
    });
}

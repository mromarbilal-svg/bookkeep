import { useEffect, useState } from 'react';

export const FALLBACK_RATES: Record<string, number> = {
    SEK: 1,
    USD: 0.095,
    AED: 0.35,
};

export function useRates() {
    const [rates, setRates] = useState(FALLBACK_RATES);

    useEffect(() => {
        async function loadRates() {
            try {
                const res = await fetch('https://open.er-api.com/v6/latest/SEK');
                const data = await res.json();
                if (data.result === 'success') {
                    setRates(data.rates);
                }
            } catch (e) {
                console.log('Could not load live rates, using fallback', e);
            }
        }
        loadRates();
    }, []);

    return rates;
}
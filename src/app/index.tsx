import { ExternalLink } from '@/components/external-link';
import { useRates } from '@/hooks/use-rates';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';


export default function HomeScreen() {
  const [user, setUser] = useState<any>(null);
  const [companyName, setCompanyName] = useState('');
  const [summary, setSummary] = useState({ income: 0, expense: 0 });
  const [displayCurrency, setDisplayCurrency] = useState('SEK');
  const rates = useRates();
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const chartData = {
    labels: ['Income', 'Expenses'],
    datasets: [{ data: [summary.income || 0, summary.expense || 0] }]
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      if (!session) router.replace('/(auth)/login');
      else fetchSummary();
    });

    async function loadCompanyName() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('profiles').select('company_name').eq('id', user.id).single();
      if (data?.company_name) setCompanyName(data.company_name);
    }
    loadCompanyName();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (!session) router.replace('/(auth)/login');
      else fetchSummary();
    });

    return () => listener.subscription.unsubscribe();
  }, [displayCurrency, rates]);

  async function fetchSummary() {
    const { data } = await supabase.from('transactions').select('amount, type, currency');
    if (!data) return;

    let income = 0;
    let expense = 0;

    data.forEach((t) => {
      const rate = rates[t.currency || 'SEK'] || 1;
      const converted = Number(t.amount) / rate * (rates[displayCurrency] || 1);
      if (t.type === 'income') income += converted;
      else expense += converted;
    });

    setSummary({ income, expense });
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  if (!user) return null;

  const balance = summary.income - summary.expense;

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#111' : '#f8f9fa' }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: isDark ? '#fff' : '#111' }]}>
          {companyName || 'Bookkeep'}
        </Text>
        <Text style={styles.email}>{user.email}</Text>
      </View>

      <View style={[styles.summaryCard, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
        <Text style={[styles.balanceLabel, { color: isDark ? '#aaa' : '#666' }]}>Balance</Text>
        <Text style={[styles.balance, balance >= 0 ? styles.positive : styles.negative]}>
          {balance.toFixed(2)} {displayCurrency}
        </Text>
        <View style={{ marginVertical: 16 }}>
          <View style={{ flexDirection: 'row', height: 24, borderRadius: 12, overflow: 'hidden', backgroundColor: isDark ? '#333' : '#eee' }}>
            <View style={{
              flex: summary.income || 1,
              backgroundColor: '#16a34a'
            }} />
            <View style={{
              flex: summary.expense || 1,
              backgroundColor: '#dc2626'
            }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
            <Text style={{ color: '#16a34a', fontWeight: '600' }}>Income</Text>
            <Text style={{ color: '#dc2626', fontWeight: '600' }}>Expenses</Text>
          </View>
        </View>
        <View style={styles.summaryRow}>
          {['SEK', 'USD', 'AED'].map((cur) => (
            <TouchableOpacity key={cur} onPress={() => setDisplayCurrency(cur)}>
              <Text style={[styles.summaryLabel, displayCurrency === cur && { fontWeight: '700', color: '#111' }]}>
                {cur}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.summaryRow}>
          <View>
            <Text style={[styles.summaryLabel, { color: isDark ? '#aaa' : '#888' }]}>Income</Text>
            <Text style={[styles.income, { color: isDark ? '#16a34a' : '#16a34a' }]}>{summary.income.toFixed(2)}</Text>
          </View>
          <View>
            <Text style={[styles.summaryLabel, { color: isDark ? '#aaa' : '#888' }]}>Expenses</Text>
            <Text style={[styles.expense, { color: isDark ? '#dc2626' : '#dc2626' }]}>{summary.expense.toFixed(2)}</Text>
          </View>
        </View>
        <ExternalLink href="https://www.exchangerate-api.com" style={styles.ratesCredit}>
          Rates By Exchange Rate API
        </ExternalLink>
      </View>

      <TouchableOpacity style={styles.card} onPress={() => router.push('/transactions')}>
        <Text style={styles.cardTitle}>Transactions</Text>
        <Text style={styles.cardSubtitle}>Add and view income & expenses</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.card} onPress={() => router.push('/settings' as any)}>
        <Text style={styles.cardTitle}>Settings</Text>
        <Text style={styles.cardSubtitle}>Company name and preferences</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.logout} onPress={signOut}>
        <Text style={styles.logoutText}>Log out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa', padding: 24 },
  header: { marginBottom: 24, marginTop: 12 },
  title: { fontSize: 34, fontWeight: '700', color: '#111' },
  email: { fontSize: 15, color: '#666', marginTop: 4 },
  summaryCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, marginBottom: 24 },
  balanceLabel: { fontSize: 14, color: '#666', marginBottom: 4 },
  balance: { fontSize: 36, fontWeight: '700', marginBottom: 20 },
  positive: { color: '#16a34a' },
  negative: { color: '#dc2626' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  ratesCredit: { fontSize: 11, color: '#888', marginTop: 12, textAlign: 'center' },
  summaryLabel: { fontSize: 13, color: '#888', marginBottom: 4 },
  income: { fontSize: 18, fontWeight: '600', color: '#16a34a' },
  expense: { fontSize: 18, fontWeight: '600', color: '#dc2626' },
  card: { backgroundColor: '#fff', padding: 20, borderRadius: 16, marginBottom: 16 },
  cardTitle: { fontSize: 18, fontWeight: '600', marginBottom: 4 },
  cardSubtitle: { fontSize: 14, color: '#666' },
  logout: { marginTop: 'auto', alignItems: 'center', padding: 16 },
  logoutText: { color: '#888', fontSize: 15 },
});
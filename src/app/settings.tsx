import { toCsv } from '@/lib/csv';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function SettingsScreen() {
  const [companyName, setCompanyName] = useState('');
  const [loading, setLoading] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase.from('profiles').select('company_name').eq('id', user.id).single();
    if (data?.company_name) setCompanyName(data.company_name);
  }

  async function save() {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from('profiles').upsert({
      id: user.id,
      company_name: companyName,
    });

    setLoading(false);
    if (error) Alert.alert('Error', error.message);
    else Alert.alert('Saved', 'Company name updated');
  }

  async function exportCsv() {
    if (Platform.OS === 'web') {
      Alert.alert('Export', 'Export is available in the phone app');
      return;
    }
    try {
      const { data, error } = await supabase
        .from('transactions')
        .select('*')
        .order('transaction_date', { ascending: true });
      if (error) throw error;

      const columns = ['transaction_date', 'type', 'category', 'description', 'amount', 'currency', 'period', 'receipt_url', 'created_at', 'id'];
      const csv = toCsv(data ?? [], columns);

      const file = new File(Paths.cache, `bookkeep-${new Date().toLocaleDateString('sv-SE')}.csv`);
      await file.write('\uFEFF' + csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Export transactions' });
    } catch (e: any) {
      Alert.alert('Export error', e.message);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#111' : '#f8f9fa' }]}>
      <Text style={[styles.title, { color: isDark ? '#fff' : '#111' }]}>Settings</Text>
      <Text style={[styles.label, { color: isDark ? '#aaa' : '#666' }]}>Company name</Text>
      <TextInput
        style={[styles.input, {
          backgroundColor: isDark ? '#1f1f1f' : '#fff',
          color: isDark ? '#fff' : '#111',
          borderColor: isDark ? '#333' : '#e5e5e5'
        }]}
        value={companyName}
        onChangeText={setCompanyName}
        placeholder="Enter company name"
        placeholderTextColor={isDark ? '#888' : '#999'}
      />
      <TouchableOpacity style={[styles.button, { backgroundColor: isDark ? '#3b82f6' : '#111' }]} onPress={save} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Saving...' : 'Save'}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.button, { backgroundColor: isDark ? '#3b82f6' : '#111', marginTop: 12 }]} onPress={toggleTheme}>
        <Text style={styles.buttonText}>Switch to {theme === 'light' ? 'Dark' : 'Light'} mode</Text>
      </TouchableOpacity>

      <TouchableOpacity style={[styles.button, { backgroundColor: isDark ? '#3b82f6' : '#111', marginTop: 12 }]} onPress={exportCsv}>
        <Text style={styles.buttonText}>Export transactions (CSV)</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa', padding: 24 },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 24 },
  label: { fontSize: 14, color: '#666', marginBottom: 8 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 14, fontSize: 16, borderWidth: 1, borderColor: '#e5e5e5', marginBottom: 20 },
  button: { backgroundColor: '#111', padding: 16, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600' },
});
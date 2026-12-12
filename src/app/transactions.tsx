import { useRates } from '@/hooks/use-rates';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import DateTimePicker from '@react-native-community/datetimepicker';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Image, Platform, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';


type Transaction = {
  id: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  description: string | null;
  created_at: string;
  receipt_url: string | null;
  transaction_date: string;
  period: string | null;
  currency: string | null;
};

const CATEGORIES = ['Food', 'Transport', 'Shopping', 'Salary', 'Rent', 'Other'];

function toDateString(d: Date) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function TransactionsScreen() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [receipt, setReceipt] = useState<string | null>(null);
  const [date, setDate] = useState(toDateString(new Date()));
  const [closedPeriods, setClosedPeriods] = useState<string[]>([]);
  const [currency, setCurrency] = useState('SEK');
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [summaryCurrency, setSummaryCurrency] = useState('SEK');
  const rates = useRates();
  const [receiptLinks, setReceiptLinks] = useState<Record<string, string>>({});

  function convert(t: Transaction) {
    const inSek = Number(t.amount) / (rates[t.currency || 'SEK'] || 1);
    return inSek * (rates[summaryCurrency] || 1);
  }
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchTransactions();
  }, []);

  async function onRefresh() {
    setRefreshing(true);
    await fetchTransactions();
    setRefreshing(false);
  }

  async function fetchTransactions() {
    setLoading(true);
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .order('transaction_date', { ascending: false });
    if (error) Alert.alert('Error', error.message);
    else {
      setTransactions(data || []);
      loadReceiptLinks(data || []);
    }
    setLoading(false);
  }

  async function pickImage() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
    });
    if (!result.canceled) setReceipt(result.assets[0].uri);
  }

  async function loadReceiptLinks(list: Transaction[]) {
    const paths = list.map(t => t.receipt_url).filter((p): p is string => !!p);
    if (paths.length === 0) return;
    const { data } = await supabase.storage.from('receipts').createSignedUrls(paths, 60 * 60);
    const links: Record<string, string> = {};
    data?.forEach(item => {
      if (item.path && item.signedUrl) links[item.path] = item.signedUrl;
    });
    setReceiptLinks(links);
  }


  async function uploadReceipt(uri: string, userId: string, transactionId: string) {
    const bytes = await new File(uri).bytes();
    const path = `${userId}/${transactionId}.jpg`;
    const { error } = await supabase.storage.from('receipts').upload(path, bytes, { contentType: 'image/jpeg' });
    if (error) {
      Alert.alert('Upload error', error.message);
      return null;
    }
    return path;
  }

  async function addTransaction() {
    const numAmount = parseFloat(amount);
    if (!numAmount || !category) {
      Alert.alert('Error', 'Amount and category are required');
      return;
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const period = date.slice(0, 7); // YYYY-MM

    const { data, error } = await supabase.from('transactions').insert({
      user_id: user.id,
      amount: numAmount,
      type,
      category,
      description: description || null,
      transaction_date: date,
      period,
      currency,
    }).select().single();

    if (error || !data) {
      Alert.alert('Error', error?.message || 'Failed to add');
      return;
    }

    if (receipt) {
      const receiptPath = await uploadReceipt(receipt, user.id, data.id);
      if (receiptPath) {
        await supabase.from('transactions').update({ receipt_url: receiptPath }).eq('id', data.id);
      }
    }

    setAmount('');
    setCategory('');
    setDescription('');
    setReceipt(null);
    setDate(toDateString(new Date()));
    fetchTransactions();
  }
  async function closePeriod(period: string) {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase.from('closed_periods').insert({
      user_id: user.id,
      period,
    });

    if (error) Alert.alert('Error', error.message);
    else setClosedPeriods([...closedPeriods, period]);
  }

  async function downloadPDF(period: string) {
    const items = grouped[period] || [];
    const income = items.filter(t => t.type === 'income').reduce((s, t) => s + convert(t), 0);
    const expense = items.filter(t => t.type === 'expense').reduce((s, t) => s + convert(t), 0);
    const balance = income - expense;
    const monthName = new Date(period + '-01').toLocaleString('en', { month: 'long', year: 'numeric' });

    const html = `
    <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; padding: 40px; color: #111; }
          h1 { margin-bottom: 4px; }
          .subtitle { color: #666; margin-bottom: 24px; }
          table { width: 100%; border-collapse: collapse; }
          th, td { padding: 10px 8px; text-align: left; border-bottom: 1px solid #eee; }
          th { background: #f8f9fa; font-weight: 600; }
          .amount { text-align: right; font-weight: 600; }
          .income { color: #16a34a; }
          .expense { color: #dc2626; }
          .summary { margin: 16px 0 24px; font-size: 15px; }
        </style>
      </head>
      <body>
        <h1>${monthName}</h1>
        <p class="subtitle">Period summary</p>
        <div class="summary">
          <strong>Income:</strong> ${income.toFixed(2)} ${summaryCurrency} &nbsp;&nbsp;
          <strong>Expenses:</strong> ${expense.toFixed(2)} ${summaryCurrency} &nbsp;&nbsp;
          <strong>Balance:</strong> ${balance.toFixed(2)} ${summaryCurrency}
        </div>
        <table>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Description</th>
            <th style="text-align:right">Amount</th>
          </tr>
          ${items.map(item => `
            <tr>
              <td>${item.transaction_date || ''}</td>
              <td>${item.category}</td>
              <td>${item.description || ''}</td>
              <td class="amount ${item.type}">${item.type === 'income' ? '+' : '-'}${item.amount} ${item.currency || ''}</td>
            </tr>
          `).join('')}
        </table>
      </body>
    </html>
  `;

    if (Platform.OS === 'web') {
      // Web: open print dialog with clean HTML
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.title = `${period}.pdf`;
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => printWindow.print(), 300);
      }
    } else {
      // Mobile
      try {
        const { base64 } = await Print.printToFileAsync({ html, base64: true });
        if (!base64) throw new Error('Could not create PDF');
        const shareable = new File(Paths.cache, `${period}.pdf`);
        await shareable.write(base64, { encoding: 'base64' });
        await Sharing.shareAsync(shareable.uri, { mimeType: 'application/pdf', UTI: '.pdf', dialogTitle: monthName });
      } catch (e: any) {
        Alert.alert('PDF error', e.message);
      }
    }
  }

  async function deleteTransaction(id: string) {
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) Alert.alert('Error', error.message);
    else fetchTransactions();
  }

  const filtered = transactions.filter(t =>
    t.category.toLowerCase().includes(search.toLowerCase()) ||
    (t.description || '').toLowerCase().includes(search.toLowerCase())
  );

  const grouped = filtered.reduce((acc, t) => {
    const key = t.period || 'No period';
    if (!acc[key]) acc[key] = [];
    acc[key].push(t);
    return acc;
  }, {} as Record<string, Transaction[]>);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: isDark ? '#111' : '#f8f9fa' }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={styles.title}>New Transaction</Text>

      <View style={styles.typeRow}>
        <TouchableOpacity
          style={[
            styles.typeBtn,
            { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' },
            type === 'expense' && { backgroundColor: isDark ? '#3b82f6' : '#111', borderColor: isDark ? '#3b82f6' : '#111' }
          ]}
          onPress={() => setType('expense')}
        >
          <Text style={[styles.typeText, { color: isDark ? '#fff' : '#333' }, type === 'expense' && styles.typeTextActive]}>
            Expense
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.typeBtn,
            { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' },
            type === 'income' && { backgroundColor: isDark ? '#3b82f6' : '#111', borderColor: isDark ? '#3b82f6' : '#111' }
          ]}
          onPress={() => setType('income')}
        >
          <Text style={[styles.typeText, { color: isDark ? '#fff' : '#333' }, type === 'income' && styles.typeTextActive]}>
            Income
          </Text>
        </TouchableOpacity>
      </View>
      <View style={styles.typeRow}>
        {['SEK', 'AED', 'USD'].map((cur) => (
          <TouchableOpacity
            key={cur}
            style={[
              styles.typeBtn,
              { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' },
              currency === cur && { backgroundColor: isDark ? '#3b82f6' : '#111', borderColor: isDark ? '#3b82f6' : '#111' }
            ]}
            onPress={() => setCurrency(cur)}
          >
            <Text style={[styles.typeText, { color: isDark ? '#fff' : '#333' }, currency === cur && styles.typeTextActive]}>
              {cur}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={[styles.input, { backgroundColor: isDark ? '#1f1f1f' : '#fff', color: isDark ? '#fff' : '#111', borderColor: isDark ? '#333' : '#e5e5e5' }]}
        placeholder="Amount"
        placeholderTextColor={isDark ? '#888' : '#999'}
        value={amount}
        onChangeText={setAmount}
        keyboardType="numeric"
      />
      {Platform.OS === 'web' ? (
        <TextInput
          style={[styles.input, { backgroundColor: isDark ? '#1f1f1f' : '#fff', color: isDark ? '#fff' : '#111', borderColor: isDark ? '#333' : '#e5e5e5' }]}
          placeholder="Date (YYYY-MM-DD)"
          placeholderTextColor={isDark ? '#888' : '#999'}
          value={date}
          onChangeText={setDate}
        />
      ) : (
        <>
          <TouchableOpacity
            style={[styles.input, { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' }]}
            onPress={() => setShowDatePicker(true)}
          >
            <Text style={{ color: isDark ? '#fff' : '#111' }}>{date}</Text>
          </TouchableOpacity>
          {showDatePicker && (
            <DateTimePicker
              value={new Date(date + 'T00:00:00')}
              mode="date"
              display="default"
              onValueChange={(_event, selectedDate) => {
                setShowDatePicker(false);
                setDate(toDateString(selectedDate));
              }}
              onDismiss={() => setShowDatePicker(false)}
            />
          )}
        </>
      )}

      <View style={styles.categories}>
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[
              styles.catBtn,
              { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' },
              category === cat && { backgroundColor: isDark ? '#3b82f6' : '#111', borderColor: isDark ? '#3b82f6' : '#111' }
            ]}
            onPress={() => setCategory(cat)}
          >
            <Text style={[styles.catText, { color: isDark ? '#fff' : '#333' }, category === cat && styles.catTextActive]}>
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={[styles.input, { backgroundColor: isDark ? '#1f1f1f' : '#fff', color: isDark ? '#fff' : '#111', borderColor: isDark ? '#333' : '#e5e5e5' }]}
        placeholder="Description (optional)"
        placeholderTextColor={isDark ? '#888' : '#999'}
        value={description}
        onChangeText={setDescription}
      />

      <TouchableOpacity
        style={[styles.photoBtn, { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' }]}
        onPress={pickImage}
      >
        <Text style={[styles.photoBtnText, { color: isDark ? '#fff' : '#333' }]}>
          {receipt ? 'Photo selected' : 'Attach receipt photo'}
        </Text>
      </TouchableOpacity>
      {receipt && <Image source={{ uri: receipt }} style={styles.preview} />}

      <TouchableOpacity style={styles.addButton} onPress={addTransaction}>
        <Text style={styles.addButtonText}>Add Transaction</Text>
      </TouchableOpacity>
      <TextInput
        style={[styles.input, { backgroundColor: isDark ? '#1f1f1f' : '#fff', color: isDark ? '#fff' : '#111', borderColor: isDark ? '#333' : '#e5e5e5' }]}
        placeholder="Search category or description"
        placeholderTextColor={isDark ? '#888' : '#999'}
        value={search}
        onChangeText={setSearch}
      />
      {loading ? (
        <Text style={{ textAlign: 'center', color: isDark ? '#aaa' : '#666', marginTop: 40 }}>Loading...</Text>
      ) : Object.keys(grouped).length === 0 ? (
        <Text style={{ textAlign: 'center', color: isDark ? '#aaa' : '#666', marginTop: 40 }}>
          {search ? 'No matching transactions' : 'No transactions yet'}
        </Text>
      ) : null}

      <Text style={styles.listTitle}>By Period</Text>
      {Object.keys(grouped).sort().reverse().map((period) => {
        const items = grouped[period];
        const income = items.filter(t => t.type === 'income').reduce((s, t) => s + convert(t), 0);

        const expense = items.filter(t => t.type === 'expense').reduce((s, t) => s + convert(t), 0);

        const balance = income - expense;
        return (
          <View key={period} style={styles.periodBlock}>
            <Text style={styles.periodTitle}>{period}</Text>
            <View style={styles.typeRow}>
              {['SEK', 'USD', 'AED'].map((cur) => (
                <TouchableOpacity
                  key={cur}
                  style={[
                    styles.typeBtn,
                    { backgroundColor: isDark ? '#1f1f1f' : '#fff', borderColor: isDark ? '#333' : '#e5e5e5' },
                    summaryCurrency === cur && { backgroundColor: isDark ? '#3b82f6' : '#111', borderColor: isDark ? '#3b82f6' : '#111' }
                  ]}
                  onPress={() => setSummaryCurrency(cur)}
                >
                  <Text style={[styles.typeText, { color: isDark ? '#fff' : '#333' }, summaryCurrency === cur && { color: '#fff' }]}>
                    {cur}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Income</Text>
                <Text style={[styles.income, styles.summaryValue]}>{income.toFixed(2)}</Text>
              </View>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Expenses</Text>
                <Text style={[styles.expense, styles.summaryValue]}>{expense.toFixed(2)}</Text>
              </View>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Balance ({summaryCurrency})</Text>
                <Text style={[balance >= 0 ? styles.income : styles.expense, styles.summaryValue]}>{balance.toFixed(2)}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={() => downloadPDF(period)}>
              <Text style={styles.closeBtnText}>Download PDF</Text>
            </TouchableOpacity>
            {!closedPeriods.includes(period) ? (
              <TouchableOpacity style={styles.closeBtn} onPress={() => closePeriod(period)}>
                <Text style={styles.closeBtnText}>Close period</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.closedText}>Closed</Text>
            )}
            {grouped[period].map((item) => (
              <View key={item.id} style={[styles.item, { backgroundColor: isDark ? '#1f1f1f' : '#fff' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemCategory, { color: isDark ? '#fff' : '#111' }]}>{item.category}</Text>
                  {item.description && <Text style={[styles.itemDesc, { color: isDark ? '#aaa' : '#666' }]}>{item.description}</Text>}
                  <Text style={[styles.itemDate, { color: isDark ? '#ccc' : '#999' }]}>{item.transaction_date}</Text>
                  {item.receipt_url && receiptLinks[item.receipt_url] && <Image source={{ uri: receiptLinks[item.receipt_url] }} style={styles.receiptThumb} />}
                </View>
                <Text style={[styles.itemAmount, item.type === 'income' ? styles.income : styles.expense]}>
                  {item.type === 'income' ? '+' : '-'}{item.amount} {item.currency || 'SEK'}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    if (Platform.OS === 'web') {
                      // Web
                      if (window.confirm('Are you sure you want to delete this transaction?')) {
                        deleteTransaction(item.id);
                      }
                    } else {
                      // Mobile
                      Alert.alert(
                        'Delete transaction',
                        'Are you sure you want to delete this transaction?',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Delete', style: 'destructive', onPress: () => deleteTransaction(item.id) }
                        ]
                      );
                    }
                  }}
                  style={styles.deleteBtn}
                >
                  <Text style={styles.deleteText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8f9fa', padding: 20 },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 20, color: '#111' },
  typeRow: { flexDirection: 'row', marginBottom: 16, gap: 10 },
  typeBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e5e5' },
  typeBtnActive: { backgroundColor: '#111', borderColor: '#111' },
  typeText: { fontWeight: '600', color: '#333' },
  typeTextActive: { color: '#fff' },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12, fontSize: 16, borderWidth: 1, borderColor: '#e5e5e5' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  catBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e5e5' },
  catBtnActive: { backgroundColor: '#111', borderColor: '#111' },
  catText: { fontSize: 14, color: '#333' },
  catTextActive: { color: '#fff' },
  photoBtn: { backgroundColor: '#fff', padding: 14, borderRadius: 12, alignItems: 'center', marginBottom: 12, borderWidth: 1, borderColor: '#e5e5e5' },
  photoBtnText: { fontWeight: '600', color: '#333' },
  preview: { width: 80, height: 80, borderRadius: 8, marginBottom: 12 },
  addButton: { backgroundColor: '#111', padding: 16, borderRadius: 12, alignItems: 'center', marginBottom: 28 },
  addButtonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  listTitle: { fontSize: 18, fontWeight: '600', marginBottom: 12, color: '#111' },
  periodBlock: { marginBottom: 24 },
  periodTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8, color: '#333' },
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 16, borderRadius: 12, marginBottom: 10 },
  itemCategory: { fontWeight: '600', fontSize: 16 },
  itemDesc: { color: '#666', fontSize: 13, marginTop: 2 },
  itemDate: { color: '#999', fontSize: 12, marginTop: 2 },
  itemAmount: { fontSize: 16, fontWeight: '700', marginRight: 12 },
  income: { color: '#16a34a' },
  expense: { color: '#dc2626' },
  deleteBtn: { padding: 6 },
  deleteText: { color: '#999', fontSize: 18 },
  receiptThumb: { width: 40, height: 40, borderRadius: 6, marginTop: 6 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12, paddingHorizontal: 4 },
  summaryCol: { flex: 1, alignItems: 'center' },
  summaryLabel: { fontSize: 12, color: '#888' },
  summaryValue: { fontWeight: '700' },
  closeBtn: { backgroundColor: '#111', padding: 10, borderRadius: 8, alignSelf: 'flex-start', marginBottom: 12 },
  closeBtnText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  closedText: { color: '#16a34a', fontWeight: '600', marginBottom: 12 },
});
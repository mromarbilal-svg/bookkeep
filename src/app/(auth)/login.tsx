import { supabase } from '@/lib/supabase';
import { useTheme } from '@/lib/theme';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  async function signIn() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) Alert.alert('Error', error.message);
    else router.replace('/');
  }



  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#111' : '#f8f9fa' }]}>
      <Text style={styles.title}>Log in</Text>
      <TextInput
        style={[styles.input, {
          backgroundColor: isDark ? '#1f1f1f' : '#fff',
          color: isDark ? '#fff' : '#111',
          borderColor: isDark ? '#333' : '#e5e5e5'
        }]}
        placeholder="Email"
        placeholderTextColor={isDark ? '#888' : '#999'}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <TextInput
        style={[styles.input, {
          backgroundColor: isDark ? '#1f1f1f' : '#fff',
          color: isDark ? '#fff' : '#111',
          borderColor: isDark ? '#333' : '#e5e5e5'
        }]}
        placeholder="Password"
        placeholderTextColor={isDark ? '#888' : '#999'}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />
      <TouchableOpacity style={styles.button} onPress={signIn} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Loading...' : 'Log in'}</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={async () => {
        const email = prompt('Enter your email');
        if (!email) return;
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        if (error) Alert.alert('Error', error.message);
        else Alert.alert('Check your email', 'Password reset link sent');
      }}>
        <Text style={{ color: '#666', marginTop: 16, textAlign: 'center' }}>Forgot password?</Text>
      </TouchableOpacity>


    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#fff' },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 24, textAlign: 'center' },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 14, marginBottom: 16, fontSize: 16 },
  button: { backgroundColor: '#000', padding: 16, borderRadius: 8, alignItems: 'center', marginBottom: 16 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  link: { textAlign: 'center', color: '#666' },
});
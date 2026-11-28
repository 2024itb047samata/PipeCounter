import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { loginUser, registerUser } from '../services/api';

export default function AuthScreen({ onLogin })  {
    const [password, setPassword] = useState('');
    const [isLogin, setIsLogin] = useState(true);
    const [showPassword, setShowPassword] = useState(false);
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const passwordsMatch = password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;
    const [email, setEmail] = useState('');
    const [name, setName] = useState('');

  return (
  <SafeAreaView style={styles.container}>
    <KeyboardAvoidingView
      style={{ flex: 1, width: '100%' }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.card}>

            <Text style={styles.title}>Pipe Counter</Text>
            <Text style={styles.subtitle}>
                 Smart Industrial Pipe Counting
            </Text>
        <View style={styles.toggleContainer}>
            <TouchableOpacity style={[styles.toggleButton, isLogin && styles.activeToggle]}
            onPress={() => setIsLogin(true)}>
                <Text style={styles.toggleText}>Login</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.toggleButton, !isLogin && styles.activeToggle]}
            onPress={() => setIsLogin(false)}>
                <Text style={styles.toggleText}>Sign Up</Text>
            </TouchableOpacity>
        </View>
        {!isLogin && (
          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor="#9CA3AF"
            value={name}
            onChangeText={setName}
            autoCapitalize="none"
          />
        )}
        <TextInput
            style={styles.input}
            placeholder="Email Address"
            placeholderTextColor="#9CA3AF"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}/>
        <View style={styles.passwordContainer}>

        <TextInput
            style={styles.passwordInput}
            placeholder="Password"
            placeholderTextColor="#9CA3AF"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"/>
        <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
            <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
        </TouchableOpacity>
        </View>

        {!isLogin && (
        <View style={styles.passwordContainer}>
            <TextInput
            style={styles.passwordInput}
            placeholder="Confirm Password"
            placeholderTextColor="#9CA3AF"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirmPassword}
            autoCapitalize="none"/>
            <TouchableOpacity onPress={() => setShowConfirmPassword(!showConfirmPassword)}>
                <Text style={styles.showText}>{showConfirmPassword ? 'Hide' : 'Show'}</Text>
            </TouchableOpacity>
        </View>
    )}
        {!isLogin && confirmPassword.length > 0 && !passwordsMatch && (
        <Text style={styles.errorText}>Passwords don't match</Text>
    )}

      <TouchableOpacity
        style={styles.submitButton}
        onPress={async () => {
          if (!email.trim() || !password) {
            alert('Please enter your email and password.');
            return;
          }

          if (!isLogin) {
            if (!name.trim()) {
              alert('Please enter a username.');
              return;
            }

            if (!confirmPassword || password !== confirmPassword) {
              alert('Passwords do not match.');
              return;
            }

            try {
              await registerUser(name.trim(), email.trim(), password);

              alert('Account created successfully! Please log in.');

              setIsLogin(true);
              setName('');
              setEmail('');
              setPassword('');
              setConfirmPassword('');

              } catch (error) {
                console.log(
                  'REGISTRATION ERROR:',
                  error.response?.data || error.message
                );

                const errorDetail = error.response?.data?.detail;

                const message = Array.isArray(errorDetail)
                  ? errorDetail.map(item => item.msg || JSON.stringify(item)).join('\n')
                  : typeof errorDetail === 'string'
                    ? errorDetail
                    : typeof errorDetail === 'object' && errorDetail !== null
                      ? JSON.stringify(errorDetail)
                      : 'Registration failed. Please try again.';

                alert(message);
              }

            return;
          }

          try {
            const data = await loginUser(email.trim(), password);

            await SecureStore.setItemAsync(
              'access_token',
              data.access_token
            );

            onLogin?.(data.user);
          }  catch (error) {
            const errorDetail = error.response?.data?.detail;

            console.log('LOGIN ERROR:', error.response?.data || error.message);

            const message = Array.isArray(errorDetail)
              ? errorDetail.map(item => item.msg).join('\n')
              : typeof errorDetail === 'string'
                ? errorDetail
                : 'Unable to connect to the server.';

            alert(message);
          }
        }}
      >
        <Text style={styles.submitText}>
          {isLogin ? 'LOGIN' : 'CREATE ACCOUNT'}
        </Text>
      </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>

  );
}

const styles = StyleSheet.create({
container: {
  flex: 1,
  backgroundColor: '#101820',
},

scrollContent: {
  flexGrow: 1,
  justifyContent: 'center',
  alignItems: 'center',
  paddingVertical: 20,
},

card: {
  width: '90%',
  backgroundColor: '#1F2937',
  padding: 25,
  borderRadius: 20,
  alignItems: 'center',
  marginVertical: 10,
},

  title: {
    color: '#38BDF8',
    fontSize: 28,
    fontWeight: 'bold',
  },
subtitle: {
  color: '#9CA3AF',
  fontSize: 13,
  marginTop: 8,
  letterSpacing: 0.5,
},

toggleContainer: {
  flexDirection: 'row',
  backgroundColor: '#101820',
  borderRadius: 10,
  padding: 4,
  marginTop: 25,
  width: '100%',
},

toggleButton: {
  flex: 1,
  paddingVertical: 12,
  alignItems: 'center',
  borderRadius: 8,
},

activeToggle: {
  backgroundColor: '#38BDF8',
},

toggleText: {
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: '600',
},

input: {
  width: '100%',
  height: 52,
  backgroundColor: '#101820',
  borderWidth: 1,
  borderColor: '#374151',
  borderRadius: 10,
  paddingHorizontal: 15,
  color: '#FFFFFF',
  fontSize: 14,
  marginTop: 20,
},
passwordContainer: {
  width: '100%',
  height: 52,
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: '#101820',
  borderWidth: 1,
  borderColor: '#374151',
  borderRadius: 10,
  paddingHorizontal: 15,
  marginTop: 15,
},

passwordInput: {
  flex: 1,
  color: '#FFFFFF',
  fontSize: 14,
},

showText: {
  color: '#38BDF8',
  fontSize: 13,
  fontWeight: '600',
},
submitButton: {
  width: '100%',
  height: 52,
  backgroundColor: '#38BDF8',
  borderRadius: 10,
  justifyContent: 'center',
  alignItems: 'center',
  marginTop: 25,
},

submitText: {
  color: '#101820',
  fontSize: 15,
  fontWeight: '800',
  letterSpacing: 1,
},
errorText: {
  color: '#EF4444',
  fontSize: 12,
  alignSelf: 'flex-start',
  marginTop: 8,
  marginLeft: 5,
  fontWeight: '600',
},
});
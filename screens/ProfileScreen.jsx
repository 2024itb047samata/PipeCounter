
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getScans } from '../services/api';

export default function ProfileScreen({ currentUser, onLogout }) {
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const handleLogout = () => {
    Alert.alert(
      'Logout',
      'Are you sure you want to logout?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: onLogout },
      ]
    );
  };

  const getLocalDate = (dateString) => {
    if (!dateString) return '';

    const date = new Date(
      dateString.replace(' ', 'T') + 'Z'
    );

    if (isNaN(date.getTime())) return '';

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  const fetchDashboard = async () => {
    try {
      setError('');

      const response = await getScans();
      const allScans = Array.isArray(response)
        ? response
        : response?.scans || [];

      if (currentUser?.id == null) {
        setScans([]);
        setError('Operator ID unavailable.');
        return;
      }

      const operatorScans = allScans.filter(
        scan => String(scan.counted_by) === String(currentUser.id)
      );

      setScans(operatorScans);
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      setError('Unable to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [currentUser?.id]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchDashboard();
  }, [currentUser?.id]);

  const today = new Date();
  const todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');

  const todayScans = scans.filter(
    scan => getLocalDate(scan.created_at) === todayKey
  );

  const totalBatches = todayScans.length;

  const totalPipes = todayScans.reduce(
    (sum, scan) => sum + (Number(scan.tube_count) || 0),
    0
  );

  const mismatches = todayScans.filter(
    scan =>
      scan.quantity !== null &&
      scan.quantity !== undefined &&
      scan.quantity !== '' &&
      Number(scan.quantity) !== Number(scan.tube_count)
  ).length;

  const latestScan = [...scans].sort(
    (a, b) => new Date(b.created_at.replace(' ', 'T') + 'Z') -
              new Date(a.created_at.replace(' ', 'T') + 'Z')
  )[0];

  const plant = latestScan?.plant || 'Not available';
  const shift = latestScan?.shift || 'Not available';

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <ActivityIndicator size="large" color="#38BDF8" />
        <Text style={styles.loadingText}>Loading dashboard...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#38BDF8"
          />
        }
      >
        <Text style={styles.title}>Dashboard</Text>
        <Text style={styles.subtitle}>
          Your daily production summary!
        </Text>

        {error ? (
          <Text style={styles.errorText}>{error}</Text>
        ) : (
          <>
            <View style={styles.operatorCard}>
              <Text style={styles.sectionLabel}>OPERATOR</Text>
              <Text style={styles.operatorId}>
                ID: {currentUser?.id}
              </Text>

              <View style={styles.detailsRow}>
                <View>
                  <Text style={styles.detailLabel}>Plant</Text>
                  <Text style={styles.detailValue}>{plant}</Text>
                </View>

                <View>
                  <Text style={styles.detailLabel}>Shift</Text>
                  <Text style={styles.detailValue}>{shift}</Text>
                </View>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Today's Summary</Text>

            <View style={styles.statsGrid}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{totalBatches}</Text>
                <Text style={styles.statLabel}>Batches Counted</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{totalPipes}</Text>
                <Text style={styles.statLabel}>Total Pipes</Text>
              </View>

              <View style={[styles.statCard, styles.mismatchCard]}>
                <Text style={[styles.statNumber, styles.mismatchNumber]}>
                  {mismatches}
                </Text>
                <Text style={styles.statLabel}>Mismatches</Text>
              </View>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>Production Overview</Text>
              <Text style={styles.infoText}>
                You have counted {totalBatches} batches containing{' '}
                {totalPipes} pipes today.
              </Text>
              <Text style={styles.infoText}>
                {mismatches} batch(es) have quantity mismatches.
              </Text>
            </View>
          </>
        )}

        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
        >
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101820',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    color: '#38BDF8',
    fontSize: 26,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    marginTop: 5,
    marginBottom: 25,
  },
  loadingText: {
    color: '#9CA3AF',
    textAlign: 'center',
    marginTop: 12,
  },
  errorText: {
    color: '#F87171',
    fontSize: 14,
    marginVertical: 20,
  },
  operatorCard: {
    backgroundColor: '#1E293B',
    padding: 18,
    borderRadius: 14,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: '#334155',
  },
  sectionLabel: {
    color: '#38BDF8',
    fontSize: 12,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  operatorId: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 8,
    marginBottom: 20,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  detailLabel: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  detailValue: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    marginTop: 5,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: 'bold',
    marginBottom: 14,
  },
  statsGrid: {
    gap: 12,
  },
  statCard: {
    backgroundColor: '#1E293B',
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
  },
  statNumber: {
    color: '#38BDF8',
    fontSize: 30,
    fontWeight: 'bold',
  },
  statLabel: {
    color: '#CBD5E1',
    fontSize: 14,
    marginTop: 5,
  },
  mismatchCard: {
    borderColor: '#78350F',
  },
  mismatchNumber: {
    color: '#F59E0B',
  },
  infoCard: {
    backgroundColor: '#17212B',
    padding: 18,
    borderRadius: 12,
    marginTop: 22,
  },
  infoTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  infoText: {
    color: '#9CA3AF',
    fontSize: 14,
    lineHeight: 22,
  },
  logoutButton: {
    backgroundColor: '#DC2626',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 30,
  },
  logoutText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: 'bold',
  },
});

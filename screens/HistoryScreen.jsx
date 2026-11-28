import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  Alert,
} from 'react-native';
import { getScans, deleteScan, getAuthenticatedImageSource, getAuthToken, getAuditPdfUrl } from '../services/api';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Picker } from '@react-native-picker/picker';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import React, { useState, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';

export default function HistoryScreen() {
const [searchQuery, setSearchQuery] = useState('');
const [selectedPlant, setSelectedPlant] = useState('All Plants');
const [selectedReport, setSelectedReport] = useState(false);
const [reportImage, setReportImage] = useState(null);
const [selectedDateRange, setSelectedDateRange] = useState('All Time');

const [appliedFilters, setAppliedFilters] = useState({
  batchId: '',
  plant: 'All Plants',
  dateRange: 'All Time',
});

const [selectedScan, setSelectedScan] = useState(null);
const [loading, setLoading] = useState(true);
const [scans, setScans] = useState([]);

const filteredScans = scans.filter((scan) => {
  const matchesBatchId = scan.batch_id
    ?.toLowerCase()
    .includes(appliedFilters.batchId);

  const matchesPlant =
    appliedFilters.plant === 'All Plants' ||
    scan.plant === appliedFilters.plant;

  let matchesDate = true;

  if (appliedFilters.dateRange !== 'All Time' && scan.created_at) {
    const scanDate = new Date(
      String(scan.created_at).replace(' ', 'T') + 'Z'
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (appliedFilters.dateRange === 'Today') {
      matchesDate = scanDate >= today;
    } else if (appliedFilters.dateRange === 'Last 7 Days') {
      const startDate = new Date(today);
      startDate.setDate(today.getDate() - 6);
      matchesDate = scanDate >= startDate;
    } else if (appliedFilters.dateRange === 'Last 30 Days') {
      const startDate = new Date(today);
      startDate.setDate(today.getDate() - 29);
      matchesDate = scanDate >= startDate;
    }
  }

  return matchesBatchId && matchesPlant && matchesDate;
});

const handleDownloadPdf = async () => {
  const batchId = selectedScan?.batch_id;

  if (!batchId) {
    Alert.alert('Error', 'Batch ID not found.');
    return;
  }

  try {
    const pdfUrl = getAuditPdfUrl(batchId);
    const token = await getAuthToken();

    const fileName = `PipeCounter_Audit_${batchId}.pdf`;

    const permissions =
      await FileSystem.StorageAccessFramework
        .requestDirectoryPermissionsAsync();

    if (!permissions.granted) {
      return;
    }

    const downloadPath =
      FileSystem.cacheDirectory + fileName;

    const result = await FileSystem.downloadAsync(
      pdfUrl,
      downloadPath,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const fileContent =
      await FileSystem.readAsStringAsync(result.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

    const savedFile =
      await FileSystem.StorageAccessFramework.createFileAsync(
        permissions.directoryUri,
        fileName,
        'application/pdf'
      );

    await FileSystem.writeAsStringAsync(
      savedFile,
      fileContent,
      {
        encoding: FileSystem.EncodingType.Base64,
      }
    );

    Alert.alert(
      'PDF Saved',
      `${fileName} saved successfully to your selected folder.`
    );

  } catch (error) {
    console.error('PDF SAVE ERROR:', error);

    Alert.alert(
      'Save Failed',
      'Unable to save the PDF. Please try again.'
    );
  }
};

const handleDownload = async () => {
  if (!reportImage) {
    Alert.alert('Image unavailable', 'No annotated image found.');
    return;
  }

  try {
    const fileUri =
      FileSystem.cacheDirectory + `annotated_tubes_${Date.now()}.jpg`;

    const token = await getAuthToken();

    const result = await FileSystem.downloadAsync(
      (await getAuthenticatedImageSource(selectedScan.id, 'annotated')).uri,
      fileUri,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    await Sharing.shareAsync(result.uri, {
      mimeType: 'image/jpeg',
      dialogTitle: 'Save Annotated Tube Image',
      UTI: 'public.jpeg',
    });
  } catch (error) {
    console.error('JPEG DOWNLOAD ERROR:', error);
    Alert.alert('Error', 'Unable to download the image.');
  }
};

const handleApplyFilters = () => {
  setAppliedFilters({
    batchId: searchQuery.trim().toLowerCase(),
    plant: selectedPlant,
    dateRange: selectedDateRange,
  });
};

useFocusEffect(
  useCallback(() => {
    const fetchScans = async () => {
      try {
        const data = await getScans();
        setScans(data.scans || []);
      } catch (error) {
        console.log('FETCH SCANS ERROR:', error.message);
      } finally {
        setLoading(false);
      }
    };

    fetchScans();
  }, [])
);

const handleDeleteScan = (scanId) => {
  Alert.alert(
    'Delete Scan',
    'Are you sure you want to delete this scan?',
    [
      {
        text: 'Cancel',
        style: 'cancel',
      },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteScan(scanId);

            setScans((previousScans) =>
              previousScans.filter((scan) => scan.id !== scanId)
            );
          } catch (error) {
            console.log('DELETE ERROR:', error.response?.data || error.message);
            Alert.alert('Error', 'Unable to delete this scan.');
          }
        },
      },
    ]
  );
};

return (
  <SafeAreaView style={styles.container}>
  {selectedReport ? (
  <ScrollView contentContainerStyle={{ padding: 20 }}>
    <TouchableOpacity
      onPress={() => setSelectedReport(false)}
      style={{ marginBottom: 20 }}
    >
      <Text style={{ color: '#38BDF8', fontSize: 16 }}>
        ← Back to History
      </Text>
    </TouchableOpacity>

    <Text style={styles.title}>TUBE COUNTING REPORT</Text>
    <Text style={styles.subtitle}>
      Detailed information about this scan
    </Text>
    <View style={styles.imagePreviewCard}>
      <Text style={styles.imagePreviewTitle}>Annotated Tube Image</Text>

      {reportImage ? (
      <Image
        source={reportImage}
        style={styles.reportPreview}
        resizeMode="contain"
      />
      ) : (
        <View style={styles.imagePlaceholder}>
          <Text style={styles.imagePlaceholderText}>
            Annotated image will appear here
          </Text>
        </View>
      )}
    </View>
    <View style={styles.detailCard}>
      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>Batch ID</Text>
        <Text style={styles.detailValue}>{selectedScan?.batch_id || '—'}</Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>Size</Text>
        <Text style={styles.detailValue}>{selectedScan?.size || '—'}</Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>Date</Text>
        <Text style={styles.detailValue}>{selectedScan?.created_at
        ? new Date(selectedScan.created_at.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
        : '—'}</Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>Shift</Text>
        <Text style={styles.detailValue}>{selectedScan?.shift || '—'}</Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>Tube Count</Text>
        <Text style={styles.detailValue}>{selectedScan?.tube_count ?? '—'}</Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailLabel}>Counted By</Text>
        <Text style={styles.detailValue}>{selectedScan?.counted_by ?? '—'}</Text>
      </View>
    </View>
    <TouchableOpacity
      style={styles.downloadButton}
      onPress={handleDownload}
      activeOpacity={0.8}
    >
      <Text style={styles.downloadButtonText}>
        ↓ Download Annotated Image (JPEG)
      </Text>
    </TouchableOpacity>

    <TouchableOpacity
      style={[
        styles.downloadButton,
        { backgroundColor: '#F59E0B', marginTop: 0 }
      ]}
      onPress={handleDownloadPdf}
      activeOpacity={0.8}
    >
      <Text style={[styles.downloadButtonText, { color: '#111827' }]}>
        ↓ Download Audit Report (PDF)
      </Text>
    </TouchableOpacity>
  </ScrollView>
  ) : (
  <ScrollView showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.title}>SCAN HISTORY</Text>
        <Text style={styles.subtitle}>
          Your previous tube counting reports
        </Text>
      </View>
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search by Batch ID..."
          placeholderTextColor="#64748B"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>
      <View style={styles.filtersContainer}>
  <View style={styles.filterItem}>
    <Text style={styles.filterLabel}>Plant</Text>
    <View style={styles.pickerWrapper}>
      <Picker
        selectedValue={selectedPlant}
        onValueChange={setSelectedPlant}
        dropdownIconColor="#38BDF8"
        style={styles.picker}
      >
        <Picker.Item label="All Plants" value="All Plants" />
        <Picker.Item label="Plant 1-0788" value="Plant 1-0788" />
        <Picker.Item label="Plant 2-0789" value="Plant 2-0789" />
      </Picker>
    </View>
  </View>

    <View style={styles.filterItem}>
      <Text style={styles.filterLabel}>Date Range</Text>
      <View style={styles.pickerWrapper}>
        <Picker
          selectedValue={selectedDateRange}
          onValueChange={setSelectedDateRange}
          dropdownIconColor="#38BDF8"
          style={styles.picker}
        >
          <Picker.Item label="All Time" value="All Time" />
          <Picker.Item label="Today" value="Today" />
          <Picker.Item label="Last 7 Days" value="Last 7 Days" />
          <Picker.Item label="Last 30 Days" value="Last 30 Days" />
        </Picker>
      </View>
    </View>
    </View>
    <TouchableOpacity
    style={styles.submitButton}
    onPress={handleApplyFilters}
    activeOpacity={0.8}>
    <Text style={styles.submitButtonText}>Apply Filters</Text>
  </TouchableOpacity>
      <View style={styles.reportHeader}>
        <Text style={styles.reportTitle}>Previous Reports</Text>
        <Text style={styles.reportSubtitle}>Your tube counting records</Text>
      </View>
{loading ? (
  <Text style={styles.subtitle}>Loading scan history...</Text>
) : filteredScans.length === 0 ? (
  <Text style={styles.subtitle}>No scan records found.</Text>
) : (
  filteredScans.map((scan) => (
    <TouchableOpacity
      key={scan.id}
      style={styles.reportCard}
      activeOpacity={0.8}
      onPress={() => {
      setSelectedScan(scan);
      setSelectedReport(true);
      setReportImage(null);

      const loadPreview = async () => {
        try {
          const imageSource = await getAuthenticatedImageSource(
            scan.id,
            'annotated'
          );

          const fileUri =
            FileSystem.cacheDirectory + `preview_${scan.id}.jpg`;

          const result = await FileSystem.downloadAsync(
            imageSource.uri,
            fileUri,
            {
              headers: imageSource.headers,
            }
          );

          setReportImage({ uri: result.uri });
        } catch (error) {
          console.log('PREVIEW ERROR:', error);
        }
      };

      loadPreview();
      }}>
      <View style={styles.cardTopRow}>
        <View>
          <Text style={styles.batchId}>{scan.batch_id}</Text>
          <Text style={styles.scanDate}>{new Date(scan.created_at.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</Text>
        </View>
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeleteScan(scan.id)}
          activeOpacity={0.8}
        >
          <Text style={styles.deleteButtonText}>Delete</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.cardDivider} />

      <View style={styles.cardBottomRow}>
        <View>
          <Text style={styles.detailLabel}>Tube Count</Text>
          <Text style={styles.tubeCount}>{scan.tube_count}</Text>
        </View>

        <View>
          <Text style={styles.detailLabel}>Plant</Text>
          <Text style={styles.detailValue}>{scan.plant || '—'}</Text>
        </View>

        <View>
          <Text style={styles.detailLabel}>Size</Text>
          <Text style={styles.detailValue}>{scan.size || '—'}</Text>
        </View>
      </View>
    </TouchableOpacity>
  ))
)}
      </ScrollView>
    )}
  </SafeAreaView>
);
}

const styles = StyleSheet.create({
container: {
    flex: 1,
    backgroundColor: '#101820',
  },
title: {
    color: '#38BDF8',
    fontSize: 24,
    fontWeight: 'bold',
  },
header: {
  paddingHorizontal: 20,
  paddingTop: 20,
  paddingBottom: 20,
},
subtitle: {
  color: '#9CA3AF',
  fontSize: 13,
  marginTop: 6,
},
searchContainer: {
  paddingHorizontal: 20,
  marginBottom: 20,
},

searchInput: {
  backgroundColor: '#1F2937',
  borderWidth: 1,
  borderColor: '#374151',
  borderRadius: 12,
  paddingHorizontal: 15,
  paddingVertical: 13,
  color: '#FFFFFF',
  fontSize: 14,
},
filtersContainer: {
  flexDirection: 'row',
  paddingHorizontal: 20,
  gap: 12,
  marginBottom: 24,
},

filterItem: {
  flex: 1,
},

filterLabel: {
  color: '#9CA3AF',
  fontSize: 12,
  marginBottom: 7,
  fontWeight: '600',
},

pickerWrapper: {
  backgroundColor: '#1F2937',
  borderWidth: 1,
  borderColor: '#374151',
  borderRadius: 10,
  overflow: 'hidden',
  height: 50,
  justifyContent: 'center',
},

picker: {
  color: '#FFFFFF',
  height: 50,
  width: '100%',
},
reportHeader: {
  paddingHorizontal: 20,
  marginBottom: 15,
},

reportTitle: {
  color: '#FFFFFF',
  fontSize: 18,
  fontWeight: 'bold',
},

reportSubtitle: {
  color: '#9CA3AF',
  fontSize: 12,
  marginTop: 4,
},
reportCard: {
  backgroundColor: '#1F2937',
  marginHorizontal: 20,
  marginBottom: 15,
  padding: 16,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: '#374151',
},

cardTopRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
},

batchId: {
  color: '#FFFFFF',
  fontSize: 15,
  fontWeight: 'bold',
},

scanDate: {
  color: '#9CA3AF',
  fontSize: 11,
  marginTop: 5,
},

deleteButton: {
  backgroundColor: '#7F1D1D',
  paddingHorizontal: 12,
  paddingVertical: 7,
  borderRadius: 8,
},

deleteButtonText: {
  color: '#FCA5A5',
  fontSize: 11,
  fontWeight: 'bold',
},
cardDivider: {
  height: 1,
  backgroundColor: '#374151',
  marginVertical: 15,
},

cardBottomRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
},

detailLabel: {
  color: '#9CA3AF',
  fontSize: 11,
  marginBottom: 6,
},

tubeCount: {
  color: '#38BDF8',
  fontSize: 24,
  fontWeight: 'bold',
},

detailValue: {
  color: '#FFFFFF',
  fontSize: 13,
  fontWeight: '600',
},
detailCard: {
  backgroundColor: '#1F2937',
  borderRadius: 14,
  borderWidth: 1,
  borderColor: '#374151',
  padding: 16,
  marginTop: 20,
},

detailRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  paddingVertical: 13,
  borderBottomWidth: 1,
  borderBottomColor: '#374151',
},
imagePreviewCard: {
  backgroundColor: '#1F2937',
  borderRadius: 14,
  borderWidth: 1,
  borderColor: '#374151',
  padding: 15,
  marginTop: 20,
},

imagePreviewTitle: {
  color: '#FFFFFF',
  fontSize: 16,
  fontWeight: 'bold',
  marginBottom: 12,
},

reportPreview: {
  width: '100%',
  height: 220,
  borderRadius: 10,
},

imagePlaceholder: {
  height: 220,
  backgroundColor: '#111827',
  borderRadius: 10,
  justifyContent: 'center',
  alignItems: 'center',
  borderWidth: 1,
  borderColor: '#374151',
  borderStyle: 'dashed',
},

imagePlaceholderText: {
  color: '#9CA3AF',
  fontSize: 13,
},
downloadButton: {
  backgroundColor: '#0EA5E9',
  paddingVertical: 14,
  borderRadius: 12,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 20,
  marginBottom: 15,
},

downloadButtonText: {
  color: '#FFFFFF',
  fontSize: 15,
  fontWeight: 'bold',
},
submitButton: {
  backgroundColor: '#0EA5E9',
  marginHorizontal: 20,
  paddingVertical: 13,
  borderRadius: 10,
  alignItems: 'center',
  justifyContent: 'center',
  marginBottom: 24,
},

submitButtonText: {
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: 'bold',
},
});
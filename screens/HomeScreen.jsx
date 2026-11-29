import {
View,
Text,
StyleSheet,
ScrollView,
TouchableOpacity,
Image,
TextInput,
PanResponder,
Animated,
Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useRef } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { countTubes, annotateTubes, saveScan } from '../services/api';
import * as ImageManipulator from 'expo-image-manipulator';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FileSystem from 'expo-file-system/legacy';


export default function HomeScreen({ currentUser }) {
const [selectedImage, setSelectedImage] = useState(null);
const [originalImage, setOriginalImage] = useState(null);
const [selectedBatchId, setSelectedBatchId] = useState('');
const [activeTool, setActiveTool] = useState('');
const [zoom, setZoom] = useState(1);
const [materialNo, setMaterialNo] = useState('');
const [materialDesc, setMaterialDesc] = useState('');
const currentHour = Number(
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date())
);
const [tubeSize, setTubeSize] = useState('');
const [quantity, setQuantity] = useState('');
const [countedQuantity, setCountedQuantity] = useState('');
const [status, setStatus] = useState('');
const [plantDisplay, setPlantDisplay] = useState('');
const [isCounting, setIsCounting] = useState(false);
const [countingStatus, setCountingStatus] = useState('');
const progressAnim = useRef(new Animated.Value(0)).current;
const [tubeCount, setTubeCount] = useState(null);
const [annotatedImage, setAnnotatedImage] = useState(null);
const [selection, setSelection] = useState(null);
const [circles, setCircles] = useState([]);
const addedCount = circles.filter(
  circle => circle.type === 'add'
).length;

const removedCount = circles.filter(
  circle => circle.type === 'remove'
).length;

const finalCount =
  tubeCount !== null
    ? tubeCount + addedCount - removedCount
    : null;

const selectionStart = useRef(null);
const [imageSize, setImageSize] = useState({
  width: 0,
  height: 0,
});
const imageCanvasRef = useRef(null);
const [sourceImageSize, setSourceImageSize] = useState({
  width: 0,
  height: 0,
});
const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
const dragStart = useRef(null);
const activeToolRef = useRef(activeTool);
activeToolRef.current = activeTool;
const panOffsetRef = useRef(panOffset);
panOffsetRef.current = panOffset;
const zoomRef = useRef(zoom);
zoomRef.current = zoom;
const scrollViewRef = useRef(null);
const resultsSectionY = useRef(0);
const [cameraPermission, requestCameraPermission] = useCameraPermissions();
const [showScanner, setShowScanner] = useState(false);
const [scanned, setScanned] = useState(false);

useEffect(() => {
  if (tubeCount !== null) {
    scrollViewRef.current?.scrollTo({
      y: resultsSectionY.current,
      animated: true,
    });
  }
}, [tubeCount]);

useEffect(() => {
  if (!isCounting) {
    progressAnim.setValue(0);
    return;
  }

  const animation = Animated.loop(
    Animated.timing(progressAnim, {
      toValue: 1,
      duration: 1200,
      easing: Easing.linear,
      useNativeDriver: true,
    })
  );

  animation.start();

  return () => animation.stop();
}, [isCounting]);

const currentShift =
  currentHour >= 6 && currentHour < 14
    ? 'A'
    : currentHour >= 14 && currentHour < 22
    ? 'B'
    : 'C';
const previewBatchId = () => {
  if (!plantDisplay || !status) return '';

  const now = new Date();

  const monthCodes = [
    '1', '2', '3', '4', '5', '6',
    '7', '8', '9', 'A', 'B', 'C'
  ];

  const year = String(now.getFullYear()).slice(-1);
  const month = monthCodes[now.getMonth()];
  const day = String(now.getDate()).padStart(2, '0');

  const plant = plantDisplay === 'Plant 1-0788' ? 'A' : 'B';
  const product = '2';

  return `${year}${month}${day}${plant}${product}${currentShift}---`;
};
const cropDataRef = useRef({});
const panResponder = useRef(
  PanResponder.create({
    onStartShouldSetPanResponder: () =>
      ['PAN', 'ENCIRCLE PART', 'ADD CIRCLE', 'REMOVE CIRCLE'].includes(activeToolRef.current),

    onMoveShouldSetPanResponder: () =>
      ['PAN', 'ENCIRCLE PART', 'ADD CIRCLE', 'REMOVE CIRCLE'].includes(activeToolRef.current),

    onPanResponderTerminationRequest: () => false,

    onPanResponderTerminate: () => {
      selectionStart.current = null;
      dragStart.current = null;
      setSelection(null);
    },

    onPanResponderGrant: (event) => {
      const { locationX, locationY, pageX, pageY } = event.nativeEvent;

      if (activeToolRef.current === 'PAN') {
        dragStart.current = { ...panOffsetRef.current };
      } else if (
        ['ENCIRCLE PART', 'ADD CIRCLE', 'REMOVE CIRCLE'].includes(activeToolRef.current)
      ) {
        selectionStart.current = { x: locationX, y: locationY, pageX, pageY,};

        if (activeToolRef.current === 'ENCIRCLE PART') {
          setSelection({
            x: locationX,
            y: locationY,
            width: 0,
            height: 0,
          });
        }
      }
    },

    onPanResponderMove: (event, gestureState) => {
      if (activeToolRef.current === 'PAN' && dragStart.current) {
        setPanOffset({
          x: dragStart.current.x + gestureState.dx,
          y: dragStart.current.y + gestureState.dy,
        });
      }

      if (
        activeToolRef.current === 'ENCIRCLE PART' &&
        selectionStart.current
      ) {
        const start = selectionStart.current;

        setSelection({
          x: Math.min(start.x, start.x + gestureState.dx),
          y: Math.min(start.y, start.y + gestureState.dy),
          width: Math.abs(gestureState.dx),
          height: Math.abs(gestureState.dy),
        });
      }
    },

    onPanResponderRelease: async (event, gestureState) => {
      if (activeToolRef.current === 'PAN') {
        dragStart.current = null;
        return;
      }

      if (!selectionStart.current) return;

      const start = selectionStart.current;

      if (
        ['ADD CIRCLE', 'REMOVE CIRCLE'].includes(activeToolRef.current)
        ) {
        const moved =
          Math.abs(gestureState.dx) > 12 ||
          Math.abs(gestureState.dy) > 12;

        if (!moved) {
        const canvasPosition = await new Promise(resolve => {
          imageCanvasRef.current.measureInWindow((x, y) => {
            resolve({ x, y });
          });
        });

        const touchX = start.x;
        const touchY = start.y;

        const {
          sourceImageSize: currentSourceImageSize,
          imageOffsetX: currentImageOffsetX,
          imageOffsetY: currentImageOffsetY,
          imageFitScale: currentImageFitScale,
        } = cropDataRef.current;

        const fittedWidth =
          currentSourceImageSize.width * currentImageFitScale;

        const fittedHeight =
          currentSourceImageSize.height * currentImageFitScale;

        const centerX = currentImageOffsetX + fittedWidth / 2;
        const centerY = currentImageOffsetY + fittedHeight / 2;

        const zoomValue = zoomRef.current;
        const pan = panOffsetRef.current;

        const imageX =
          (touchX - centerX) / zoomValue + centerX - pan.x;

          const imageY =
          (touchY - centerY) / zoomValue + centerY - pan.y;

        const nx = (imageX - currentImageOffsetX) / fittedWidth;
        const ny = (imageY - currentImageOffsetY) / fittedHeight;

          if (
            fittedWidth > 0 &&
            fittedHeight > 0 &&
            nx >= 0 && nx <= 1 &&
            ny >= 0 && ny <= 1
          ) {
            setCircles(previous => [
            ...previous,
            {
              nx,
              ny,
              type: activeToolRef.current === 'ADD CIRCLE' ? 'add' : 'remove',
            },
          ]);
          }
        }

        selectionStart.current = null;
        setSelection(null);
        return;
      }

      // Existing ENCIRCLE PART crop functionality
      const selectionX = Math.min(start.x, start.x + gestureState.dx);
      const selectionY = Math.min(start.y, start.y + gestureState.dy);
      const selectionWidth = Math.abs(gestureState.dx);
      const selectionHeight = Math.abs(gestureState.dy);

      if (selectionWidth > 20 && selectionHeight > 20) {
        try {
          const {
            selectedImage,
            sourceImageSize,
            imageOffsetX,
            imageOffsetY,
            imageFitScale,
          } = cropDataRef.current;

          if (!selectedImage || !sourceImageSize.width || !imageFitScale) {
            return;
          }

          const originX = Math.max(
            0,
            Math.floor((selectionX - imageOffsetX) / imageFitScale)
          );

          const originY = Math.max(
            0,
            Math.floor((selectionY - imageOffsetY) / imageFitScale)
          );

          const right = Math.min(
            sourceImageSize.width,
            Math.ceil(
              (selectionX + selectionWidth - imageOffsetX) / imageFitScale
            )
          );

          const bottom = Math.min(
            sourceImageSize.height,
            Math.ceil(
              (selectionY + selectionHeight - imageOffsetY) / imageFitScale
            )
          );

          const cropWidth = right - originX;
          const cropHeight = bottom - originY;

          if (cropWidth <= 0 || cropHeight <= 0) {
            return;
          }

          const croppedImage = await ImageManipulator.manipulateAsync(
            selectedImage,
            [
              {
                crop: {
                  originX,
                  originY,
                  width: cropWidth,
                  height: cropHeight,
                },
              },
            ],
            {
              compress: 1,
              format: ImageManipulator.SaveFormat.JPEG,
            }
          );

          setSelectedImage(croppedImage.uri);

          Image.getSize(croppedImage.uri, (width, height) => {
            setSourceImageSize({ width, height });
          });

          setSelection(null);
          setCircles([]);
          setZoom(1);
          setPanOffset({ x: 0, y: 0 });
          setTubeCount(null);
          setAnnotatedImage(null);
        } catch (error) {
          console.log('IMAGE CROP ERROR:', error);
        }
      }

      selectionStart.current = null;
    },
  })
).current;

const pickImage = async () => {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    quality: 1,
  });

  if (!result.canceled) {
    const uri = result.assets[0].uri;
    setSelectedImage(uri);
    setOriginalImage(uri);

    Image.getSize(uri, (width, height) => {
      setSourceImageSize({ width, height });
    });

    setZoom(1);
    setSelection(null);
    setCircles([]);
    setPanOffset({ x: 0, y: 0 });
    setTubeCount(null);
    setAnnotatedImage(null);
  }
};

const takePhoto = async () => {
  const permission = await ImagePicker.requestCameraPermissionsAsync();

  if (!permission.granted) {
    alert('Camera permission is required.');
    return;
  }

  const result = await ImagePicker.launchCameraAsync({
    allowsEditing: true,
    quality: 1,
  });

  if (!result.canceled) {
    const uri = result.assets[0].uri;
    setSelectedImage(uri);
    setOriginalImage(uri);

    Image.getSize(uri, (width, height) => {
      setSourceImageSize({ width, height });
    });

    setZoom(1);
    setSelection(null);
    setCircles([]);
    setPanOffset({ x: 0, y: 0 });
    setTubeCount(null);
    setAnnotatedImage(null);
  }
};

const handleCountTubes = async () => {
  if (!selectedImage) {
    alert('Please select an image first.');
    return;
  }

  if (!plantDisplay) {
    alert('Please select a plant.');
    return;
  }

  if (!status) {
    alert('Please select a status.');
    return;
  }

  try {
    setIsCounting(true);
    setCountingStatus('Counting tubes...');
    setTubeCount(null);
    setAnnotatedImage(null);
    setCircles([]);

    const result = await countTubes(selectedImage);

    setCountingStatus('Generating annotated image...');
    const annotation = await annotateTubes(selectedImage);


    const annotatedUri =
      FileSystem.cacheDirectory + `annotated_${Date.now()}.jpg`;

    await FileSystem.writeAsStringAsync(
      annotatedUri,
      annotation.image,
      { encoding: FileSystem.EncodingType.Base64 }
    );

    setAnnotatedImage(annotatedUri);
    setTubeCount(result.count);

    setCountingStatus('Counting completed. Verify the result.');
  } catch (error) {
    console.error('COUNTING ERROR:', error);
    alert(
      error.response?.data?.detail ||
      error.message ||
      'Failed to count tubes.'
    );
  } finally {
    setIsCounting(false);
  }
};

const handleSaveScan = async () => {
  if (tubeCount === null || !selectedImage) {
    alert('Please count the tubes first.');
    return;
  }

  try {
    setIsCounting(true);
    setCountingStatus('Saving verified count...');

    const savedScan = await saveScan(selectedImage, {
      tube_count: finalCount,
      ai_count: tubeCount,
      final_count: finalCount,
      quantity: quantity.trim() !== '' ? Number(quantity) : null,
      plant: plantDisplay,
      size: tubeSize || null,
      shift: currentShift,
      counted_by: currentUser?.id ?? null,
    });

    setSelectedBatchId(savedScan.batch_id);
    setCountedQuantity(quantity);

    // Clear the completed scan from the Home Screen
    setSelectedImage(null);
    setAnnotatedImage(null);
    setOriginalImage(null);
    setMaterialNo('');
    setMaterialDesc('');
    setTubeSize('');
    setQuantity('');
    setStatus('');
    setPlantDisplay('');
    setTubeCount(null);
    setCircles([]);
    setSelection(null);
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });

    alert('Verified tube count saved successfully!');
    console.log('SCAN SAVED:', savedScan);

  } catch (error) {
    console.error('SAVE SCAN ERROR:', error);
    alert(
      error.response?.data?.detail ||
      error.message ||
      'Failed to save scan.'
    );
  } finally {
    setIsCounting(false);
    setCountingStatus('');
  }
};

const imageFitScale =
  sourceImageSize.width && imageSize.width
    ? Math.min(
        imageSize.width / sourceImageSize.width,
        imageSize.height / sourceImageSize.height
      )
    : 1;

const fittedImageWidth = sourceImageSize.width * imageFitScale;
const fittedImageHeight = sourceImageSize.height * imageFitScale;

const imageOffsetX = (imageSize.width - fittedImageWidth) / 2;
const imageOffsetY = (imageSize.height - fittedImageHeight) / 2;

const handleBarcodeScanned = ({ data }) => {
  if (scanned) return;

  setScanned(true);

  try {
    const raw = String(data).trim();

    let materialNumber = '';
    let scannedTubeSize = '';

    try {
      const parsed = JSON.parse(raw);

      materialNumber = String(
        parsed.material_no || parsed.material_number || ''
      );

      scannedTubeSize = String(
        parsed.tube_size || parsed.size || ''
      );
    } catch {
      materialNumber = raw.match(/\b\d{16}\b/)?.[0] || '';
    }

    if (!/^\d{16}$/.test(materialNumber)) {
      alert('Valid 16-digit Material Number not found.');
      setScanned(false);
      return;
    }

    if (!scannedTubeSize) {
      alert('Tube Size not found in QR code.');
      setScanned(false);
      return;
    }

    setMaterialNo(materialNumber);
    setTubeSize(scannedTubeSize);
    setShowScanner(false);

    alert('Material Number and Tube Size scanned successfully!');
  } catch (error) {
    console.log('QR SCAN ERROR:', error);
    setScanned(false);
  }
};

cropDataRef.current = {
  selectedImage,
  sourceImageSize,
  imageOffsetX,
  imageOffsetY,
  imageFitScale,
};

  return (
  <SafeAreaView style={styles.container}>
    <ScrollView ref={scrollViewRef}>
      <View style={styles.header}>

        <View>
          <Text style={styles.appName}>PIPE COUNTER</Text>
          <Text style={styles.tagline}>
            Smart Industrial Tube Counting
          </Text>
        </View>

        <TouchableOpacity style={styles.profileButton}>
          <Text style={styles.profileText}>S</Text>
        </TouchableOpacity>

      </View>
      <View style={styles.imageCard}>
        <Text style={styles.sectionTitle}>Tube Image</Text>

    <View style={styles.imagePlaceholder}>
      {selectedImage ? (
        <View
          ref={imageCanvasRef}
          style={styles.imageCanvas}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setImageSize({ width, height });
          }}
        >
          <Image
              pointerEvents="none"
              source={{ uri: annotatedImage || selectedImage }}
              style={{
              position: 'absolute',
              width: fittedImageWidth,
              height: fittedImageHeight,
              left: imageOffsetX,
              top: imageOffsetY,
              transform: [
                { scale: zoom },
                { translateX: panOffset.x },
                { translateY: panOffset.y },
              ],
            }}
            resizeMode="contain"
          />
        <View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: imageOffsetX,
          top: imageOffsetY,
          width: fittedImageWidth,
          height: fittedImageHeight,
          transform: [
            { scale: zoom },
            { translateX: panOffset.x },
            { translateY: panOffset.y },
          ],
        }}
      >
      {circles.map((circle, index) => {
        const circleSize = Math.min(
          fittedImageWidth,
          fittedImageHeight
        ) * 0.035;

        return (
          <View
            key={index}
            style={{
              position: 'absolute',
              left: circle.nx * fittedImageWidth - circleSize / 2,
              top: circle.ny * fittedImageHeight - circleSize / 2,
              width: circleSize,
              height: circleSize,
              borderWidth: 1.5,
              borderColor: circle.type === 'add' ? '#F59E0B' : '#EF4444',
              borderRadius: circleSize / 2,
              backgroundColor:
                circle.type === 'add'
                  ? 'rgba(245,158,11,0.12)'
                  : 'rgba(239,68,68,0.15)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
          {circle.type === 'remove' && (
            <Text style={{ color: '#EF4444', fontWeight: 'bold', fontSize: 17 }}>
              ×
            </Text>
          )}
        </View>
        );
      })} 
      </View>

          {selection && (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: selection.x,
                top: selection.y,
                width: selection.width,
                height: selection.height,
                borderWidth: 2,
                borderColor: '#F59E0B',
                borderRadius: 999,
                backgroundColor: 'rgba(245,158,11,0.10)',
              }}
            />
          )}
          {['PAN', 'ENCIRCLE PART', 'ADD CIRCLE', 'REMOVE CIRCLE'].includes(activeTool) && (
          <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />
        )}
        </View>
        ) : (
          <>
            <Text style={styles.placeholderIcon}>📷</Text>
            <Text style={styles.placeholderText}>
              Upload or capture a tube image
            </Text>
            <Text style={styles.hintText}>
              Supports stacked and individual tubes
            </Text>
          </>
        )}
    </View>

    <View style={styles.buttonRow}>
        <TouchableOpacity style={styles.actionButton} onPress={pickImage}>
            <Text style={styles.buttonText}>Gallery</Text>
        </TouchableOpacity>

        <TouchableOpacity
            style={styles.actionButton} onPress={takePhoto}>
            <Text style={styles.buttonText}>Camera</Text>
        </TouchableOpacity>
      </View>

        <View style={styles.toolbar}>
          {[
            ['PAN', 'ZOOM IN'],
            ['ZOOM OUT', 'RESET', 'ENCIRCLE PART'],
            ...(tubeCount !== null
              ? [['ADD CIRCLE', 'REMOVE CIRCLE']]
              : []),
            ['DELETE'],
          ].map((row, rowIndex) => (
            <View
              key={rowIndex}
              style={[
                styles.toolbarRow,
                row.length === 1 && styles.lastToolbarRow,
              ]}
            >
              {row.map((item) => (
                <TouchableOpacity
                    key={item}
                    onPressIn={() => setActiveTool(item)}
                    onPressOut={() => {
                      if (item === 'DELETE') {
                        setActiveTool('');
                      }
                    }}
                    onPress={() => {
                      if (item === 'DELETE') {
                      setSelectedImage(null);
                      setSelection(null);
                      setCircles([]);
                      setZoom(1);
                      setTubeCount(null);
                      setAnnotatedImage(null);
                      setImageSize({ width: 0, height: 0 });
                      setPanOffset({ x: 0, y: 0 });
                      setOriginalImage(null);
                      setSourceImageSize({ width: 0, height: 0 });
                    }

                    if (item === 'ZOOM IN') {
                      setZoom(prev => Math.min(prev + 0.3, 3));
                    }

                    if (item === 'ZOOM OUT') {
                      setZoom(prev => Math.max(prev - 0.3, 1));
                    }

                    if (item === 'RESET') {
                      if (originalImage) {
                        setSelectedImage(originalImage);

                        Image.getSize(originalImage, (width, height) => {
                          setSourceImageSize({ width, height });
                        });
                      }

                      setSelection(null);
                      setCircles([]);
                      setZoom(1);
                      setPanOffset({ x: 0, y: 0 });
                      setTubeCount(null);
                      setAnnotatedImage(null);
                    }
                  }}
                style={[
                  styles.toolButton,
                  item === 'DELETE' && styles.deleteToolButton,
                  activeTool === item && item !== 'DELETE' && styles.activeToolButton,
                ]}
                >
                  <Text style={styles.toolButtonText}>{item}</Text>
                </TouchableOpacity>
              ))}
            </View>
          ))}
        </View>

        <View style={styles.batchCard}>
        <Text style={styles.sectionTitle}>Batch Information</Text>
        <View style={[styles.fieldContainer, { flex: 1 }]}>
          <Text style={styles.fieldLabel}>Plant Display</Text>
          <View style={styles.pickerContainer}>
            <Picker
              selectedValue={plantDisplay}
              onValueChange={(value) => {
              setPlantDisplay(value);
              setSelectedBatchId('');
            }}
              dropdownIconColor="#38BDF8"
              style={styles.picker}>
              <Picker.Item label="Select Plant" value="" />
              <Picker.Item label="Plant 1-0788" value="Plant 1-0788" />
              <Picker.Item label="Plant 2-0789" value="Plant 2-0789" />
            </Picker>
          </View>
        </View>

      <View style={styles.fieldRow}>
        <View style={[styles.fieldContainer, { flex: 1 }]}>
          <Text style={styles.fieldLabel}>Status</Text>
          <View style={styles.pickerContainer}>
          <Picker
            selectedValue={status}
            onValueChange={(value) => {
              setStatus(value);
              setSelectedBatchId('');
            }}
            dropdownIconColor="#38BDF8"
            style={styles.picker}>
            <Picker.Item label="Select Status" value="" />
            <Picker.Item label="KB" value="KB" />
            <Picker.Item label="WB" value="WB" />
            <Picker.Item label="RC" value="RC" />
            <Picker.Item label="RL" value="RL" />
          </Picker>
          </View>
        </View>

          <View style={[styles.fieldContainer, { flex: 1 }]}>
            <Text style={styles.fieldLabel}>Batch ID</Text>
            <View style={styles.pickerContainer}>
              <Text
                style={{
                  color: '#FFFFFF',
                  fontSize: 14,
                  paddingHorizontal: 10,
                }}
              >
                {selectedBatchId || previewBatchId()}
              </Text>
            </View>
          </View>
          </View>

          <View style={styles.fieldRow}>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Tube Size</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="Enter tube size"
              placeholderTextColor="#9CA3AF"
              value={tubeSize}
              onChangeText={(value) => setTubeSize(value.slice(0, 15))}
              maxLength={15}
            />
          </View>

          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Quantity</Text>
            <TextInput
              style={styles.fieldInput}
              placeholder="Enter quantity"
              placeholderTextColor="#9CA3AF"
              value={quantity}
              keyboardType="decimal-pad"
              onChangeText={(value) => {
                if (/^\d{0,3}(\.\d{0,3})?$/.test(value)) {
                  setQuantity(value);
                }
              }}
            />
          </View>
        </View>

        <View style={[styles.fieldContainer, { marginTop: 16 }]}>
          <Text style={styles.fieldLabel}>Material No.</Text>
          <TextInput
            style={styles.fieldInput}
            placeholder="Enter material number"
            placeholderTextColor="#9CA3AF"
              value={materialNo}
              onChangeText={(value) => {
                const numericValue = value.replace(/[^0-9]/g, '');
                setMaterialNo(numericValue.slice(0, 18));
              }}
              keyboardType="number-pad"
              maxLength={18}
          />
            <TouchableOpacity
              style={styles.scanButton}
              onPress={async () => {
                if (!cameraPermission?.granted) {
                  const permission = await requestCameraPermission();
                  if (!permission.granted) return;
                }

                setScanned(false);
                setShowScanner(true);
              }}
            >
              <Text style={styles.scanButtonText}>
                ▦ SCAN QR / BARCODE
              </Text>
            </TouchableOpacity>
        </View>
        <View style={styles.fieldContainer}>
          <Text style={styles.fieldLabel}>Material Description</Text>
          <TextInput
            style={styles.fieldInput}
            placeholder="Enter material description"
            placeholderTextColor="#9CA3AF"
              value={materialDesc}
              onChangeText={(value) => setMaterialDesc(value.slice(0, 100))}
              maxLength={100}
            textAlignVertical="top"/>
        </View>
        <View style={styles.fieldRow}>
          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Date</Text>
            <TextInput
              style={styles.fieldInput}
              value={new Date().toLocaleDateString('en-GB')}
              editable={false}
              placeholderTextColor="#9CA3AF"/>
          </View>

          <View style={styles.halfField}>
            <Text style={styles.fieldLabel}>Counted By</Text>
            <TextInput
              style={[styles.fieldInput , { width: 100 }]}
                value={String(currentUser?.id ?? '')}
                editable={false}
                placeholder="User ID"
                placeholderTextColor="#9CA3AF"/>
          </View>

          <View style={styles.fieldContainer}>
            <Text style={styles.fieldLabel}>Shift</Text>
            <TextInput
            style={[styles.fieldInput, { width: 100 }]}
            placeholder="Enter shift"
            value={currentShift}
            editable={false}
            placeholderTextColor="#9CA3AF"/>
        </View>

        </View>
        </View>
        <TouchableOpacity
          style={[
            styles.countButton,
            (!selectedImage || isCounting) && styles.disabledButton,
          ]}
          disabled={!selectedImage || isCounting}
          onPress={handleCountTubes}
        >
          <Text style={styles.countButtonText}>
            {isCounting ? 'COUNTING...' : 'COUNT TUBES'}
          </Text>
        </TouchableOpacity>

        {isCounting && (
          <View style={styles.progressContainer}>
            <Text style={styles.progressText}>
              {countingStatus}
            </Text>

            <View style={styles.progressTrack}>
              <Animated.View
                style={[
                  styles.progressBar,
                  {
                    transform: [
                      {
                        translateX: progressAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-120, 300],
                        }),
                      },
                    ],
                  },
                ]}
              />
            </View>

            <Text style={styles.progressHint}>
              Please wait while PipeCounter processes your image...
            </Text>
          </View>
        )}
                {tubeCount !== null && (
          <TouchableOpacity
            style={[
              styles.countButton,
               { backgroundColor: '#00a2f9' },
              isCounting && styles.disabledButton,
            ]}
            disabled={isCounting}
            onPress={handleSaveScan}
          >
            <Text style={styles.countButtonText}>
              {isCounting ? 'SAVING...' : 'SAVE VERIFIED COUNT'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

    <View
      style={styles.resultCard}
      onLayout={(event) => {
        resultsSectionY.current = event.nativeEvent.layout.y;
      }}>
      <Text style={styles.resultTitle}>Counting Results</Text>
        <Text style={styles.resultSubtitle}>
          AI-powered tube detection summary
        </Text>

      <View style={styles.totalCount}>
        <Text style={styles.countLabel}>AI COUNT</Text>
        <Text style={styles.countValue}>
          {tubeCount !== null ? tubeCount : '--'}
        </Text>
      </View>

      <View style={[styles.totalCount, { marginTop: 15 }]}>
        <Text style={styles.countLabel}>FINAL COUNT</Text>
        <Text style={styles.countValue}>
          {finalCount !== null ? finalCount : '--'}
        </Text>
      </View>
    </View>

    </ScrollView>
    {showScanner && (
  <View style={styles.scannerOverlay}>
    <Text style={styles.scannerTitle}>Scan Bundle Tag</Text>

    <CameraView
      style={styles.camera}
      facing="back"
      barcodeScannerSettings={{
        barcodeTypes: [
          'qr',
          'code128',
          'code39',
          'ean13',
          'ean8',
          'upc_a',
          'upc_e',
          'itf14',
        ],
      }}
      onBarcodeScanned={scanned ? undefined : handleBarcodeScanned}
    />

    <Text style={styles.scannerHint}>
      Align the QR code or barcode inside the camera
    </Text>

    <TouchableOpacity
      style={styles.closeScannerButton}
      onPress={() => setShowScanner(false)}
    >
      <Text style={styles.scanButtonText}>CLOSE SCANNER</Text>
    </TouchableOpacity>
  </View>
)}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
  flex: 1,
  backgroundColor: '#000000',
},
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#1F2937',
  },

  appName: {
    color: '#38BDF8',
    fontSize: 20,
    fontWeight: 'bold',
  },

  tagline: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 5,
  },

  profileButton: {
    backgroundColor: '#38BDF8',
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileText: {
    color: '#101820',
    fontWeight: 'bold',
  },

  imageCard: {
  backgroundColor: '#1F2937',
  margin: 16,
  padding: 16,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: '#374151',
},

sectionTitle: {
  color: '#F9FAFB',
  fontSize: 23,
  fontWeight: 'bold',
  marginBottom: 15,
},

imagePlaceholder: {
  height: 200,
  backgroundColor: '#101820',
  borderWidth: 1,
  borderColor: '#374151',
  borderStyle: 'dashed',
  borderRadius: 12,
  justifyContent: 'center',
  alignItems: 'center',
},

placeholderIcon: {
  fontSize: 38,
  marginBottom: 10,
},

placeholderText: {
  color: '#F9FAFB',
  fontSize: 14,
  fontWeight: '600',
},

hintText: {
  color: '#9CA3AF',
  fontSize: 11,
  marginTop: 7,
},

buttonRow: {
  flexDirection: 'row',
  gap: 12,
  marginTop: 15,
},

actionButton: {
  flex: 1,
  backgroundColor: '#38BDF8',
  paddingVertical: 13,
  borderRadius: 10,
  alignItems: 'center',
},

buttonText: {
  color: '#101820',
  fontWeight: 'bold',
  fontSize: 13,
},
countButton: {
  backgroundColor: '#F59E0B',
  marginTop: 20,
  marginBottom: 20,
  paddingVertical: 16,
  borderRadius: 12,
  alignItems: 'center',
},

disabledButton: {
  backgroundColor: '#4B5563',
  opacity: 0.6,
},

countButtonText: {
  color: '#000000',
  fontSize: 16,
  fontWeight: 'bold',
  letterSpacing: 1.2,
},


toolbar: {
  marginHorizontal: 0,
  marginTop: 16,
  marginBottom: 20,
  gap: 10,
},

toolbarRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  gap: 10,
},

lastToolbarRow: {
  justifyContent: 'center',
},

toolButton: {
  flex: 1,
  height: 46,
  backgroundColor: '#111827',
  borderWidth: 1,
  borderColor: '#38BDF8',
  borderRadius: 10,
  justifyContent: 'center',
  alignItems: 'center',
  paddingHorizontal: 4,
},

toolButtonText: {
  color: '#E5E7EB',
  fontSize: 11,
  fontWeight: '700',
  textAlign: 'center',
},

deleteToolButton: {
  marginTop : 10,
  flex: 0,
  width: '48%',
  backgroundColor: '#7F1D1D',
  borderColor: '#EF4444',
  borderWidth: 2,
},

activeToolButton: {
  backgroundColor: '#164E63',
  borderColor: '#38BDF8',
  borderWidth: 2,
},

batchCard: {
  backgroundColor: '#111827',
  marginHorizontal: 5,
  marginTop: 20,
  marginBottom: 20,
  padding: 20,
  borderRadius: 18,
  borderWidth: 1,
  borderColor: '#374151',
},

fieldContainer: {
  marginBottom: 16,
},

halfField: {
  flex: 1,
},

fieldLabel: {
  color: '#F9FAFB',
  fontSize: 13,
  fontWeight: '600',
  marginBottom: 8,
},

fieldInput: {
  height: 48,
  width: '100%' ,
  backgroundColor: '#000000',
  borderWidth: 1,
  borderColor: '#374151',
  borderRadius: 9,
  paddingHorizontal: 10,
  color: '#FFFFFF',
  fontSize: 14,
},

pickerContainer: {
  height: 48,
  backgroundColor: '#000000',
  borderWidth: 1,
  borderColor: '#374151',
  borderRadius: 9,
  justifyContent: 'center',
  overflow: 'hidden',
},

picker: {
  color: '#FFFFFF',
  width: '100%',
},

fieldRow: {
  flexDirection: 'row',
  gap: 12,
},

resultCard: {
  backgroundColor: '#111827',
  marginHorizontal: 16,
  marginBottom: 25,
  padding: 20,
  borderRadius: 18,
  borderWidth: 1,
  borderColor: '#374151',
},

resultTitle: {
  color: '#F9FAFB',
  fontSize: 19,
  fontWeight: 'bold',
},

resultSubtitle: {
  color: '#9CA3AF',
  fontSize: 11,
  marginTop: 5,
  marginBottom: 20,
},

totalCount: {
  backgroundColor: '#000000',
  borderRadius: 14,
  padding: 22,
  alignItems: 'center',
  borderWidth: 1,
  borderColor: '#38BDF8',
},

countLabel: {
  color: '#9CA3AF',
  fontSize: 12,
  fontWeight: '600',
  letterSpacing: 1.5,
},

countValue: {
  color: '#38BDF8',
  fontSize: 42,
  fontWeight: 'bold',
  marginTop: 8,
},

imageCanvas: {
  width: '100%',
  height: 200,
  position: 'relative',
  overflow: 'hidden',
  borderRadius: 12,
},

previewImage: {
  width: '100%',
  height: '100%',
},

markerPosition: {
  position: 'absolute',
  alignItems: 'center',
  zIndex: 10,
},

numberMarker: {
  width: 30,
  height: 30,
  borderRadius: 15,
  backgroundColor: '#0EA5E9',
  borderWidth: 1.5,
  borderColor: '#FFFFFF',
  alignItems: 'center',
  justifyContent: 'center',
},

markerText: {
  color: '#FFFFFF',
  fontSize: 12,
  fontWeight: 'bold',
},

confidenceBadge: {
  position: 'absolute',
  left: 34,
  top: -5,
  backgroundColor: '#F59E0B',
  paddingHorizontal: 8,
  paddingVertical: 5,
  borderRadius: 12,
  minWidth: 48,
  alignItems: 'center',
},

confidenceText: {
  color: '#111827',
  fontSize: 11,
  fontWeight: 'bold',
},
progressContainer: {
  marginHorizontal: 16,
  marginBottom: 20,
  padding: 15,
  backgroundColor: '#111827',
  borderRadius: 12,
  borderWidth: 1,
  borderColor: '#374151',
},

progressText: {
  color: '#38BDF8',
  fontSize: 13,
  fontWeight: '600',
  marginBottom: 12,
},

progressTrack: {
  height: 8,
  backgroundColor: '#374151',
  borderRadius: 10,
  overflow: 'hidden',
},

progressBar: {
  width: '35%',
  height: 8,
  backgroundColor: '#F59E0B',
  borderRadius: 10,
},

progressHint: {
  color: '#9CA3AF',
  fontSize: 11,
  marginTop: 10,
},

mismatchText: {
  color: '#EF4444',
  fontSize: 13,
  fontWeight: 'bold',
  marginTop: 12,
  textAlign: 'center',
},
scanButton: {
  backgroundColor: '#164E63',
  borderColor: '#38BDF8',
  borderWidth: 1,
  padding: 13,
  borderRadius: 10,
  alignItems: 'center',
  marginTop: 8,
  marginBottom: 12,
},

scanButtonText: {
  color: '#FFFFFF',
  fontWeight: 'bold',
  fontSize: 13,
},

scannerOverlay: {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: '#000000',
  zIndex: 100,
  padding: 20,
  justifyContent: 'center',
},

scannerTitle: {
  color: '#38BDF8',
  fontSize: 22,
  fontWeight: 'bold',
  textAlign: 'center',
  marginBottom: 20,
},

camera: {
  width: '100%',
  height: 350,
  borderRadius: 16,
  overflow: 'hidden',
},

scannerHint: {
  color: '#D1D5DB',
  textAlign: 'center',
  marginTop: 18,
},

closeScannerButton: {
  backgroundColor: '#7F1D1D',
  padding: 14,
  borderRadius: 10,
  alignItems: 'center',
  marginTop: 25,
},
});
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API = axios.create({
  baseURL: 'https://pipecounter-git-1047363534391.asia-south1.run.app',
  headers: {
    'Content-Type': 'application/json',
  },
});

const TOKEN_KEY = 'access_token';

export const saveAuthToken = async (token) => {
  await AsyncStorage.setItem(TOKEN_KEY, token);
};

export const getAuthToken = async () => {
  return await AsyncStorage.getItem(TOKEN_KEY);
};

export const clearAuthToken = async () => {
  await AsyncStorage.removeItem(TOKEN_KEY);
};

API.interceptors.request.use(async (config) => {
  const token = await getAuthToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export const loginUser = async (email, password) => {
  const response = await API.post('/auth/login', {
    email,
    password,
  });

  if (response.data.access_token) {
    await saveAuthToken(response.data.access_token);
  }

  return response.data;
};

export const registerUser = async (name, email, password) => {
  const response = await API.post('/auth/register', {
    name,
    email,
    password,
  });

  return response.data;
};

export const countTubes = async (imageUri) => {
  const formData = new FormData();

  formData.append('file', {
    uri: imageUri,
    name: 'pipes.jpg',
    type: 'image/jpeg',
  });

  const response = await API.post('/count-tubes', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return response.data;
};

export const annotateTubes = async (imageUri) => {
  const formData = new FormData();

  formData.append('file', {
    uri: imageUri,
    name: 'pipes.jpg',
    type: 'image/jpeg',
  });

  const response = await API.post('/annotate-tubes', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return response.data;
};

export const saveScan = async (imageUri, scanData) => {
  const formData = new FormData();

  formData.append('file', {
    uri: imageUri,
    name: 'scan.jpg',
    type: 'image/jpeg',
  });

  Object.entries(scanData).forEach(([key, value]) => {
    if (value !== null && value !== undefined) {
      formData.append(key, String(value));
    }
  });

  const response = await API.post('/save-scan', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });

  return response.data;
};

export const getScans = async () => {
  const response = await API.get('/scans');
  return response.data;
};

export const deleteScan = async (scanId) => {
  const response = await API.delete(`/scans/${scanId}`);
  return response.data;
};

export const getAuthenticatedImageSource = async (scanId, imageType) => {
  const token = await getAuthToken();

  return {
    uri: `${API.defaults.baseURL}/scans/${scanId}/image/${imageType}`,
    headers: {
      Authorization: `Bearer ${token}`,
    },
  };
};

export const getAuditPdfUrl = (batchId) => {
  return `${API.defaults.baseURL}/scans/batch/${encodeURIComponent(batchId)}/audit-pdf`;
};

export default API;
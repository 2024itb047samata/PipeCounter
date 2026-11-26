import axios from 'axios';

const API = axios.create({
  baseURL: 'http://10.21.170.149:8000',
  headers: {
    'Content-Type': 'application/json',
  },
});

export const loginUser = async (email, password) => {
  const response = await API.post('/auth/login', {
    email,
    password,
  });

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

export const getImageUrl = (imagePath) => {
  if (!imagePath) return null;

  const normalizedPath = imagePath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');

  return `${API.defaults.baseURL}/${normalizedPath}`;
};

export const getAuditPdfUrl = (batchId) => {
  return `${API.defaults.baseURL}/scans/batch/${encodeURIComponent(batchId)}/audit-pdf`;
};
export default API;
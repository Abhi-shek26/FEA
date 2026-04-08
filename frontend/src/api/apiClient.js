import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Settlements API
export const settlementsAPI = {
  upload: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/settlements/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  getAll: (status, page = 1, limit = 20) => {
    return api.get('/settlements', { params: { status, page, limit } });
  },
  getDetail: (id) => {
    return api.get(`/settlements/${id}`);
  }
};

// Jobs API
export const jobsAPI = {
  reconcile: (batchId = null) => {
    return api.post('/jobs/reconcile', { batchId });
  },
  getAll: (page = 1, limit = 10) => {
    return api.get('/jobs', { params: { page, limit } });
  },
  getDetail: (jobId) => {
    return api.get(`/jobs/${jobId}`);
  }
};

// Notifications API
export const notificationsAPI = {
  getAll: (status = null, page = 1, limit = 20) => {
    return api.get('/notifications', { params: { status, page, limit } });
  },
  getSummary: () => {
    return api.get('/notifications/stats/summary');
  },
  getDetail: (id) => {
    return api.get(`/notifications/${id}`);
  }
};

export default api;

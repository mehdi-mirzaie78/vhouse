import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "/api";

export const axiosInstance = axios.create({
  baseURL: API_URL,
  withCredentials: true,
});

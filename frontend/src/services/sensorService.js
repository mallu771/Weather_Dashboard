import api from "./api";

export const getSensors = async () => {
    const response = await api.get("/sensors");
    return response.data;
};

export const getSensorHealth = async () => {
    const response = await api.get("/sensors/health");
    return response.data;
};
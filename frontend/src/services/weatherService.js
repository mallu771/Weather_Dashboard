import api from "./api";

export const getLiveWeather = async () => {
    const response = await api.get("/weather/live");
    return response.data;
};

export const getHistoricalWeather = async (parameter = "temperature") => {
    const response = await api.get("/weather/history", {
        params: { parameter }
    });

    return response.data;
};
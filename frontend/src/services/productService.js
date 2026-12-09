import api from "./api";

const API_BASE_URL = import.meta.env.VITE_API_URL.replace(/\/api\/?$/, "");

export const getProducts = async () => {
    const response = await api.get("/products");

    return response.data.map((product) => ({
        ...product,
        imageUrl: `${API_BASE_URL}${product.imageUrl}`
    }));
};

export const uploadProductImage = async (file) => {
    const formData = new FormData();

    formData.append("image", file);

    const response = await api.post("/products", formData);

    return response.data;
};

export const deleteProductImage = async (id) => {
    const response = await api.delete(`/products/${id}`);

    return response.data;
};
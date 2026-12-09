import React from "react";

import { useEffect, useRef, useState } from "react";

import {
    getProducts,
    uploadProductImage,
    deleteProductImage
} from "../../services/productService";

import "./WeatherProducts.css";

export default function WeatherProducts() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");

    const fileInputRef = useRef(null);
    const carouselRef = useRef(null);

    const loadProducts = async () => {
        try {
            setLoading(true);
            setError("");

            const data = await getProducts();

            setProducts(data);

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to load weather product images"
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadProducts();
    }, []);

    const handleUpload = async (event) => {
        const file = event.target.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            setError("Please select a JPG, PNG or WEBP image.");
            event.target.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError("Image size must be less than 5 MB.");
            event.target.value = "";
            return;
        }

        if (products.length >= 10) {
            setError("Maximum 10 images are allowed.");
            event.target.value = "";
            return;
        }

        try {
            setUploading(true);
            setError("");

            await uploadProductImage(file);

            await loadProducts();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Image upload failed"
            );
        } finally {
            setUploading(false);

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }
        }
    };

    const handleDelete = async (id) => {
        const confirmed = window.confirm(
            "Are you sure you want to delete this image?"
        );

        if (!confirmed) return;

        try {
            setError("");

            await deleteProductImage(id);

            await loadProducts();

        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to delete image"
            );
        }
    };

    const scrollCarousel = (direction) => {
        if (!carouselRef.current) return;

        carouselRef.current.scrollBy({
            left: direction * 320,
            behavior: "smooth"
        });
    };

    return (
        <section className="weather-products">

            <div className="products-header">

                <div>
                    <h2>Weather Products</h2>

                    <p>
                        Weather imagery and observation products
                    </p>

                    <span className="product-count">
                        {products.length} / 10 images
                    </span>
                </div>

                <div className="product-actions">

                    <button
                        className="carousel-button"
                        onClick={() => scrollCarousel(-1)}
                        type="button"
                        aria-label="Previous images"
                    >
                        &#10094;
                    </button>

                    <button
                        className="carousel-button"
                        onClick={() => scrollCarousel(1)}
                        type="button"
                        aria-label="Next images"
                    >
                        &#10095;
                    </button>

                    <button
                        className="upload-button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading || products.length >= 10}
                        type="button"
                    >
                        {uploading ? "Uploading..." : "+ Upload Image"}
                    </button>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                        onChange={handleUpload}
                    />

                </div>

            </div>

            {error && (
                <div className="product-error">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="product-message">
                    Loading weather products...
                </div>
            ) : products.length === 0 ? (
                <div className="product-message">
                    No weather product images found.
                    Upload your first image to get started.
                </div>
            ) : (
                <div
                    className="products-carousel"
                    ref={carouselRef}
                >
                    {products.map((product) => (
                        <div
                            className="product-card"
                            key={product.id}
                        >

                            <img
                                src={product.imageUrl}
                                alt={`Weather product ${product.id}`}
                                loading="lazy"
                            />

                            <div className="product-card-footer">

                                <span>
                                    Weather Product {product.displayOrder}
                                </span>

                                <button
                                    className="delete-button"
                                    onClick={() => handleDelete(product.id)}
                                    type="button"
                                    aria-label={`Delete image ${product.id}`}
                                >
                                    Delete
                                </button>

                            </div>

                        </div>
                    ))}
                </div>
            )}

        </section>
    );
}
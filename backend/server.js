import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import multer from "multer";

import db from "./src/db.js";

dotenv.config();

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173"
}));

app.use(express.json());

// ----------------------------------------
// MULTER IMAGE UPLOAD CONFIGURATION
// ----------------------------------------

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: (_req, file, cb) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, PNG and WEBP images are allowed"));
        }
    }
});

// ----------------------------------------
// HEALTH CHECK
// ----------------------------------------

app.get("/api/health", (_req, res) => {
    res.json({
        status: "OK",
        service: "Global Weather Dashboard API"
    });
});

// ----------------------------------------
// DASHBOARD SUMMARY
// ----------------------------------------

app.get("/api/dashboard/summary", async (_req, res, next) => {
    try {
        const [[weather]] = await db.query(`
            SELECT
                MAX(IF(p.code='temperature',r.value,NULL)) AS temperature,
                MAX(IF(p.code='humidity',r.value,NULL)) AS humidity,
                MAX(IF(p.code='wind_speed',r.value,NULL)) AS windSpeed
            FROM sensor_readings r
            JOIN weather_parameters p
                ON p.id = r.parameter_id
        `);

        const [[sensors]] = await db.query(`
            SELECT
                COUNT(*) AS totalSensors,
                COALESCE(SUM(status='online'),0) AS onlineSensors,
                COALESCE(SUM(status='warning'),0) AS warningSensors,
                COALESCE(SUM(status='offline'),0) AS offlineSensors
            FROM sensors
        `);

        res.json({
            ...weather,
            ...sensors
        });

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// LIVE WEATHER
// ----------------------------------------

app.get("/api/weather/live", async (_req, res, next) => {
    try {
        const [rows] = await db.query(`
            SELECT
                p.code AS parameter,
                p.label,
                p.unit,
                r.value,
                r.recorded_at AS recordedAt,
                s.name AS sensorName
            FROM sensor_readings r
            JOIN weather_parameters p
                ON p.id = r.parameter_id
            JOIN sensors s
                ON s.id = r.sensor_id
            JOIN (
                SELECT
                    sensor_id,
                    parameter_id,
                    MAX(recorded_at) AS latestTime
                FROM sensor_readings
                GROUP BY sensor_id, parameter_id
            ) latest
                ON latest.sensor_id = r.sensor_id
                AND latest.parameter_id = r.parameter_id
                AND latest.latestTime = r.recorded_at
            ORDER BY p.label
        `);

        res.json(rows);

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// HISTORICAL WEATHER
// ----------------------------------------

app.get("/api/weather/history", async (req, res, next) => {
    try {
        const parameter = req.query.parameter || "temperature";

        const allowedParameters = [
            "temperature",
            "humidity",
            "wind_speed",
            "wind_direction",
            "rainfall",
            "pressure"
        ];

        if (!allowedParameters.includes(parameter)) {
            return res.status(400).json({
                message: "Invalid weather parameter"
            });
        }

        const [rows] = await db.query(`
            SELECT
                p.code AS parameter,
                p.unit,
                r.value,
                r.recorded_at AS recordedAt
            FROM sensor_readings r
            JOIN weather_parameters p
                ON p.id = r.parameter_id
            WHERE p.code = ?
            ORDER BY r.recorded_at DESC
            LIMIT 200
        `, [parameter]);

        res.json(rows.reverse());

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// SENSORS
// ----------------------------------------

app.get("/api/sensors", async (_req, res, next) => {
    try {
        const [rows] = await db.query(`
            SELECT
                code,
                name,
                status,
                last_seen AS lastSeen
            FROM sensors
            ORDER BY name
        `);

        res.json(rows);

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// SENSOR HEALTH
// ----------------------------------------

app.get("/api/sensors/health", async (_req, res, next) => {
    try {
        const [rows] = await db.query(`
            SELECT
                s.code,
                s.name,
                s.status,
                h.battery_percent AS batteryPercent,
                h.signal_strength AS signalStrength,
                h.message,
                h.checked_at AS checkedAt
            FROM sensors s
            LEFT JOIN sensor_health h
                ON h.sensor_id = s.id
            ORDER BY s.name
        `);

        res.json(rows);

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// WEATHER PRODUCTS: GET MAXIMUM 10 IMAGES
// ----------------------------------------

app.get("/api/products", async (_req, res, next) => {
    try {
        const [rows] = await db.query(`
            SELECT
                id,
                mime_type AS mimeType,
                display_order AS displayOrder
            FROM weather_products
            ORDER BY display_order, id
            LIMIT 10
        `);

        const products = rows.map((item) => ({
            ...item,
            imageUrl: `/api/products/${item.id}/image`
        }));

        res.json(products);

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// GET SINGLE IMAGE FROM MYSQL
// ----------------------------------------

app.get("/api/products/:id/image", async (req, res, next) => {
    try {
        const [rows] = await db.query(`
            SELECT image_data, mime_type
            FROM weather_products
            WHERE id = ?
        `, [req.params.id]);

        if (rows.length === 0) {
            return res.status(404).json({
                message: "Image not found"
            });
        }

        res.setHeader("Content-Type", rows[0].mime_type);
        res.setHeader("Cache-Control", "public, max-age=3600");

        res.send(rows[0].image_data);

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// UPLOAD IMAGE INTO MYSQL
// ----------------------------------------

app.post("/api/products", upload.single("image"), async (req, res, next) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Please select an image"
            });
        }

        const [[countResult]] = await db.query(`
            SELECT COUNT(*) AS total
            FROM weather_products
        `);

        if (countResult.total >= 10) {
            return res.status(400).json({
                message: "Maximum 10 weather product images are allowed"
            });
        }

        const displayOrder = Number(countResult.total) + 1;

        const [result] = await db.query(`
            INSERT INTO weather_products
            (image_data, mime_type, display_order)
            VALUES (?, ?, ?)
        `, [
            req.file.buffer,
            req.file.mimetype,
            displayOrder
        ]);

        res.status(201).json({
            message: "Image uploaded successfully",
            id: result.insertId,
            imageUrl: `/api/products/${result.insertId}/image`
        });

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// DELETE IMAGE
// ----------------------------------------

app.delete("/api/products/:id", async (req, res, next) => {
    try {
        const [result] = await db.query(`
            DELETE FROM weather_products
            WHERE id = ?
        `, [req.params.id]);

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "Image not found"
            });
        }

        res.json({
            message: "Image deleted successfully"
        });

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// LAUNCH CRITERIA
// ----------------------------------------

app.get("/api/launch/criteria", async (_req, res, next) => {
    try {
        const [rows] = await db.query(`
            SELECT *
            FROM launch_criteria
            ORDER BY id
        `);

        res.json(rows);

    } catch (error) {
        next(error);
    }
});

// ----------------------------------------
// WEATHER PRODUCTS UPLOAD ERROR HANDLING
// ----------------------------------------

app.use((error, _req, res, _next) => {
    console.error(error);

    if (
        error instanceof multer.MulterError ||
        error.message === "Only JPG, PNG and WEBP images are allowed"
    ) {
        return res.status(400).json({
            message: error.message
        });
    }

    res.status(500).json({
        message: "API error",
        detail: error.message
    });
});

// ----------------------------------------
// START SERVER
// ----------------------------------------

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`API running on http://localhost:${PORT}`);
});
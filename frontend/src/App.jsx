// frontend/src/App.jsx

import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import Highcharts from "highcharts";
import HighchartsReact from "highcharts-react-official";

import WeatherProducts from "./components/WeatherProducts/WeatherProducts";
import "./index.css";

// --------------------------------------------------
// API CONFIGURATION
// --------------------------------------------------

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  timeout: 15000,
  headers: {
    Accept: "application/json",
  },
});

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

const parameters = [
  { key: "temperature", label: "Temperature", unit: "°C" },
  { key: "humidity", label: "Humidity", unit: "%" },
  { key: "pressure", label: "Pressure", unit: "hPa" },
  { key: "wind_speed", label: "Wind Speed", unit: "m/s" },
  { key: "rainfall", label: "Rainfall", unit: "mm" },
  { key: "wind_direction", label: "Wind Direction", unit: "°" },
];

const navigation = [
  { id: "overview", label: "Overview", icon: "⌂" },
  { id: "live", label: "Live Weather", icon: "◉" },
  { id: "products", label: "Weather Products", icon: "▤" },
  { id: "historical", label: "Historical Data", icon: "▥" },
  { id: "sensors", label: "Sensor Health", icon: "⌁" },
  { id: "launch", label: "Launch Criteria", icon: "✓" },
];

// --------------------------------------------------
// HELPER FUNCTIONS
// --------------------------------------------------

const formatDate = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const getTimestamp = (item) =>
  item.timestamp ||
  item.recordedAt ||
  item.recorded_at ||
  item.reading_time ||
  item.created_at ||
  item.date ||
  null;

const getApiRecords = (response) => {
  const result = response?.data ?? response;

  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.readings)) return result.readings;
  if (Array.isArray(result?.records)) return result.records;

  return [];
};

// Convert backend row-based readings into chart-friendly records.
// Example backend row:
// { parameter: "temperature", value: 28.5, recordedAt: "..." }

const pivotWeatherRecords = (records = []) => {
  const grouped = new Map();

  records.forEach((item) => {
    const timestamp = getTimestamp(item);

    if (!timestamp) return;

    if (!grouped.has(timestamp)) {
      grouped.set(timestamp, {
        timestamp,
        temperature: null,
        humidity: null,
        pressure: null,
        wind_speed: null,
        rainfall: null,
        wind_direction: null,
      });
    }

    const record = grouped.get(timestamp);

    const parameter = item.parameter;
    const value = Number(item.value);

    if (
      parameter &&
      Object.prototype.hasOwnProperty.call(record, parameter) &&
      Number.isFinite(value)
    ) {
      record[parameter] = value;
    } else {
      parameters.forEach(({ key }) => {
        if (item[key] !== undefined && item[key] !== null) {
          const parsedValue = Number(item[key]);

          record[key] = Number.isFinite(parsedValue)
            ? parsedValue
            : null;
        }
      });
    }
  });

  return Array.from(grouped.values()).sort(
    (a, b) =>
      new Date(a.timestamp).getTime() -
      new Date(b.timestamp).getTime()
  );
};

// --------------------------------------------------
// HIGHCHARTS OPTIONS
// --------------------------------------------------

const getChartOptions = ({
  title,
  data,
  parameter,
  chartType = "line",
  live = false,
}) => {
  const selected = parameters.find((item) => item.key === parameter);

  const chartData = data
    .map((item) => {
      const timestamp = new Date(item.timestamp).getTime();
      const value = item[parameter];

      if (
        !Number.isFinite(timestamp) ||
        value === null ||
        value === undefined ||
        !Number.isFinite(Number(value))
      ) {
        return null;
      }

      return [timestamp, Number(value)];
    })
    .filter(Boolean);

  return {
    chart: {
      type: chartType,
      height: 380,
      backgroundColor: "transparent",
      zooming: {
        type: "x",
      },
      animation: true,
    },

    title: {
      text: title,
      align: "left",
      style: {
        fontSize: "17px",
        fontWeight: "600",
      },
    },

    subtitle: {
      text: live
        ? "Recent readings from the weather database"
        : "Historical weather readings",
    },

    time: {
      useUTC: false,
    },

    xAxis: {
      type: "datetime",
      title: {
        text: "Date and Time",
      },
      dateTimeLabelFormats: {
        hour: "%d %b, %H:%M",
        day: "%d %b",
      },
    },

    yAxis: {
      title: {
        text: selected ? `${selected.label} (${selected.unit})` : "",
      },
    },

    tooltip: {
      shared: true,
      xDateFormat: "%d %b %Y, %H:%M",
      valueSuffix: selected ? ` ${selected.unit}` : "",
    },

    legend: {
      enabled: true,
    },

    credits: {
      enabled: false,
    },

    exporting: {
      enabled: true,
    },

    plotOptions: {
      series: {
        marker: {
          enabled: false,
        },
        animation: true,
      },
      column: {
        borderRadius: 3,
      },
    },

    series: [
      {
        name: selected?.label || parameter,
        data: chartData,
        color: "#2563eb",
        lineWidth: 2,
      },
    ],

    responsive: {
      rules: [
        {
          condition: {
            maxWidth: 600,
          },
          chartOptions: {
            chart: {
              height: 320,
            },
            xAxis: {
              labels: {
                rotation: -45,
              },
            },
          },
        },
      ],
    },
  };
};

// --------------------------------------------------
// SUMMARY CARD
// --------------------------------------------------

function SummaryCard({ title, value, unit, icon }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{title}</p>
        <span className="text-2xl text-blue-600">{icon}</span>
      </div>

      <div className="mt-3 text-2xl font-bold text-gray-900">
        {value ?? "--"}

        <span className="ml-1 text-sm font-normal text-gray-500">
          {unit}
        </span>
      </div>
    </div>
  );
}

// --------------------------------------------------
// WEATHER CHART
// --------------------------------------------------

function WeatherChart({
  title,
  data = [],
  parameter,
  chartType = "line",
  live = false,
}) {
  const options = useMemo(
    () =>
      getChartOptions({
        title,
        data,
        parameter,
        chartType,
        live,
      }),
    [title, data, parameter, chartType, live]
  );

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
      {data.length ? (
        <HighchartsReact
          highcharts={Highcharts}
          options={options}
          immutable={true}
        />
      ) : (
        <div className="flex h-80 items-center justify-center text-gray-500">
          No chart data available.
        </div>
      )}
    </div>
  );
}

// --------------------------------------------------
// OVERVIEW PAGE
// --------------------------------------------------

function Overview({ summary, history }) {
  const [parameter, setParameter] = useState("temperature");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Weather Dashboard
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          SDSC SHAR Weather Monitoring
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          title="Average Temperature"
          value={
            summary?.averageTemperature ??
            summary?.temperature
          }
          unit="°C"
          icon="🌡️"
        />

        <SummaryCard
          title="Average Humidity"
          value={
            summary?.averageHumidity ??
            summary?.humidity
          }
          unit="%"
          icon="💧"
        />

        <SummaryCard
          title="Average Pressure"
          value={
            summary?.averagePressure ??
            summary?.pressure
          }
          unit="hPa"
          icon="◉"
        />

        <SummaryCard
          title="Total Sensors"
          value={summary?.totalSensors}
          unit="Sensors"
          icon="⌁"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {parameters.map((item) => (
          <button
            key={item.key}
            onClick={() => setParameter(item.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium ${
              parameter === item.key
                ? "bg-blue-600 text-white"
                : "border bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <WeatherChart
        title="Weather Trend"
        data={history}
        parameter={parameter}
      />
    </div>
  );
}

// --------------------------------------------------
// LIVE WEATHER PAGE
// --------------------------------------------------

function LiveWeather({ data, history }) {
  const [parameter, setParameter] = useState("temperature");

  const selected = parameters.find(
    (item) => item.key === parameter
  );

  // Find the latest reading for each parameter.
  const latestValues = {};

  data.forEach((item) => {
    const key = item.parameter;

    if (!key) return;

    const value = Number(item.value);

    if (Number.isFinite(value)) {
      latestValues[key] = value;
    }
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Live Weather
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          Latest available sensor readings
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {parameters.map((item) => (
          <button
            key={item.key}
            onClick={() => setParameter(item.key)}
            className={`rounded-xl border p-4 text-left transition ${
              parameter === item.key
                ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600"
                : "border-gray-200 bg-white hover:border-blue-300"
            }`}
          >
            <p className="text-sm text-gray-500">
              {item.label}
            </p>

            <p className="mt-2 text-2xl font-bold">
              {latestValues[item.key] ?? "--"}

              <span className="ml-1 text-sm font-normal text-gray-500">
                {item.unit}
              </span>
            </p>
          </button>
        ))}
      </div>

      <WeatherChart
        title={`${selected?.label || "Weather"} - Recent Readings`}
        data={history}
        parameter={parameter}
        chartType="line"
        live={true}
      />

      <p className="text-xs text-gray-500">
        Latest values are taken from the sensor readings returned by the API.
        The chart uses the historical readings currently available in the database.
      </p>
    </div>
  );
}

// --------------------------------------------------
// HISTORICAL DATA PAGE
// --------------------------------------------------

function HistoricalData({ data }) {
  const validDates = useMemo(
    () =>
      data
        .map((item) => new Date(item.timestamp))
        .filter((date) => !Number.isNaN(date.getTime()))
        .sort((a, b) => a - b),
    [data]
  );

  const availableStart = validDates[0];
  const availableEnd = validDates[validDates.length - 1];

  const [parameter, setParameter] = useState("temperature");
  const [chartType, setChartType] = useState("line");

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [appliedRange, setAppliedRange] = useState({
    start: "",
    end: "",
  });

  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!availableStart || !availableEnd) return;

    const start = formatDate(availableStart);
    const end = formatDate(availableEnd);

    setStartDate(start);
    setEndDate(end);
    setAppliedRange({ start, end });
    setSubmitted(true);
  }, [availableStart?.getTime(), availableEnd?.getTime()]);

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!startDate || !endDate) {
      alert("Please select both dates.");
      return;
    }

    if (startDate > endDate) {
      alert("Start date cannot be after end date.");
      return;
    }

    setAppliedRange({
      start: startDate,
      end: endDate,
    });

    setSubmitted(true);
  };

  const filteredData = useMemo(() => {
    if (!submitted || !appliedRange.start || !appliedRange.end) {
      return [];
    }

    return data.filter((item) => {
      const date = new Date(item.timestamp);

      if (Number.isNaN(date.getTime())) return false;

      const dateValue = formatDate(date);

      return (
        dateValue >= appliedRange.start &&
        dateValue <= appliedRange.end
      );
    });
  }, [data, appliedRange, submitted]);

  const selected = parameters.find(
    (item) => item.key === parameter
  );

  const parameterData = filteredData.filter(
    (item) =>
      item[parameter] !== null &&
      item[parameter] !== undefined
  );

  const chartTypes = [
    { value: "line", label: "Line" },
    { value: "spline", label: "Spline" },
    { value: "column", label: "Column" },
    { value: "bar", label: "Bar" },
    { value: "area", label: "Area" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Historical Weather Data
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          Search and visualize historical weather readings
        </p>
      </div>

      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
        <h2 className="font-semibold text-blue-900">
          Available Data Range
        </h2>

        <p className="mt-1 text-sm text-blue-800">
          {availableStart && availableEnd
            ? `${formatDate(availableStart)} to ${formatDate(availableEnd)}`
            : "No historical data available"}
        </p>

        <p className="mt-1 text-xs text-blue-700">
          {data.length} grouped timestamps available
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-4 rounded-xl border bg-white p-5 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <div>
          <label className="mb-2 block text-sm font-medium">
            Parameter
          </label>

          <select
            value={parameter}
            onChange={(event) => setParameter(event.target.value)}
            className="w-full rounded-lg border border-gray-300 p-2.5"
          >
            {parameters.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Chart Type
          </label>

          <select
            value={chartType}
            onChange={(event) => setChartType(event.target.value)}
            className="w-full rounded-lg border border-gray-300 p-2.5"
          >
            {chartTypes.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            Start Date
          </label>

          <input
            type="date"
            value={startDate}
            min={availableStart ? formatDate(availableStart) : undefined}
            max={endDate || undefined}
            onChange={(event) => setStartDate(event.target.value)}
            className="w-full rounded-lg border border-gray-300 p-2.5"
            required
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium">
            End Date
          </label>

          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            max={availableEnd ? formatDate(availableEnd) : undefined}
            onChange={(event) => setEndDate(event.target.value)}
            className="w-full rounded-lg border border-gray-300 p-2.5"
            required
          />
        </div>

        <div className="flex items-end">
          <button
            type="submit"
            className="w-full rounded-lg bg-blue-600 px-5 py-2.5 font-semibold text-white hover:bg-blue-700"
          >
            Submit
          </button>
        </div>
      </form>

      {submitted && (
        <>
          <WeatherChart
            title={`${selected?.label || "Weather"} Historical Chart`}
            data={parameterData}
            parameter={parameter}
            chartType={chartType}
          />

          <div className="overflow-hidden rounded-xl border bg-white shadow-sm">
            <div className="border-b p-4">
              <h2 className="font-semibold">
                Historical Readings
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                {parameterData.length} records found
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="p-3">Date</th>
                    <th className="p-3">Time</th>
                    <th className="p-3">{selected?.label}</th>
                    <th className="p-3">Unit</th>
                  </tr>
                </thead>

                <tbody>
                  {parameterData.map((item, index) => {
                    const date = new Date(item.timestamp);

                    return (
                      <tr
                        key={`${item.timestamp}-${index}`}
                        className="border-t"
                      >
                        <td className="p-3">
                          {date.toLocaleDateString()}
                        </td>

                        <td className="p-3">
                          {date.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>

                        <td className="p-3 font-medium">
                          {item[parameter]}
                        </td>

                        <td className="p-3">
                          {selected?.unit}
                        </td>
                      </tr>
                    );
                  })}

                  {!parameterData.length && (
                    <tr>
                      <td
                        colSpan="4"
                        className="p-8 text-center text-gray-500"
                      >
                        No records found for the selected parameter and date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// --------------------------------------------------
// GENERIC DATA TABLE
// --------------------------------------------------

function DataPage({ title, description, data = [], columns = [] }) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          {title}
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          {description || "Data retrieved from the weather database"}
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-50">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="p-4 font-semibold"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {data.map((item, index) => (
              <tr
                key={item.id ?? index}
                className="border-t"
              >
                {columns.map((column) => {
                  const value = item[column.key];

                  return (
                    <td
                      key={column.key}
                      className="p-4"
                    >
                      {value === true
                        ? "Enabled"
                        : value === false
                          ? "Disabled"
                          : value ?? "--"}
                    </td>
                  );
                })}
              </tr>
            ))}

            {!data.length && (
              <tr>
                <td
                  colSpan={columns.length || 1}
                  className="p-8 text-center text-gray-500"
                >
                  No records available.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// --------------------------------------------------
// MAIN APP COMPONENT
// --------------------------------------------------

export default function App() {
  const [activePage, setActivePage] = useState("overview");

  const [summary, setSummary] = useState({});
  const [liveData, setLiveData] = useState([]);
  const [historicalData, setHistoricalData] = useState([]);
  const [sensors, setSensors] = useState([]);
  const [launchCriteria, setLaunchCriteria] = useState([]);

  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [apiConnected, setApiConnected] = useState(false);

  // ------------------------------------------------
  // LOAD DATA FROM BACKEND
  // ------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    const loadDashboardData = async () => {
      setLoading(true);
      setApiError("");

      try {
        const results = await Promise.allSettled([
          API.get("/dashboard/summary"),
          API.get("/weather/live"),

          API.get("/weather/history", {
            params: { parameter: "temperature" },
          }),

          API.get("/weather/history", {
            params: { parameter: "humidity" },
          }),

          API.get("/weather/history", {
            params: { parameter: "pressure" },
          }),

          API.get("/weather/history", {
            params: { parameter: "wind_speed" },
          }),

          API.get("/weather/history", {
            params: { parameter: "rainfall" },
          }),

          API.get("/weather/history", {
            params: { parameter: "wind_direction" },
          }),

          API.get("/sensors"),
          API.get("/launch/criteria"),
        ]);

        if (cancelled) return;

        const [
          summaryResult,
          liveResult,
          temperatureResult,
          humidityResult,
          pressureResult,
          windResult,
          rainfallResult,
          directionResult,
          sensorsResult,
          launchResult,
        ] = results;

        let successfulRequests = 0;

        // Dashboard summary
        if (summaryResult.status === "fulfilled") {
          const result = summaryResult.value.data;
          const summaryData = result?.data ?? result;

          if (summaryData && typeof summaryData === "object") {
            setSummary(summaryData);
            successfulRequests++;
          }
        }

        // Latest sensor readings
        if (liveResult.status === "fulfilled") {
          const records = getApiRecords(liveResult.value);

          setLiveData(records);
          successfulRequests++;
        }

        // Historical readings from all parameters
        const historyResults = [
          temperatureResult,
          humidityResult,
          pressureResult,
          windResult,
          rainfallResult,
          directionResult,
        ];

        const historicalRows = historyResults.flatMap((result) => {
          if (result.status !== "fulfilled") return [];

          successfulRequests++;

          return getApiRecords(result.value);
        });

        setHistoricalData(
          pivotWeatherRecords(historicalRows)
        );

        // Sensors
        if (sensorsResult.status === "fulfilled") {
          setSensors(getApiRecords(sensorsResult.value));
          successfulRequests++;
        }

        // Launch criteria
        if (launchResult.status === "fulfilled") {
          setLaunchCriteria(getApiRecords(launchResult.value));
          successfulRequests++;
        }

        setApiConnected(successfulRequests > 0);

        if (successfulRequests === 0) {
          setApiError(
            "Unable to connect to the backend. Please check your API server."
          );
        }
      } catch (error) {
        console.error("Dashboard API error:", error);

        if (!cancelled) {
          setApiError(
            error.response?.data?.message ||
              error.message ||
              "Unable to load dashboard data."
          );

          setApiConnected(false);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, []);

  // ------------------------------------------------
  // PAGE NAVIGATION
  // ------------------------------------------------

  const renderPage = () => {
    switch (activePage) {
      case "overview":
        return (
          <Overview
            summary={summary}
            history={historicalData}
          />
        );

      case "live":
        return (
          <LiveWeather
            data={liveData}
            history={historicalData}
          />
        );

      case "historical":
        return (
          <HistoricalData data={historicalData} />
        );

      case "products":
        return <WeatherProducts />;

      case "sensors":
        return (
          <DataPage
            title="Sensor Health"
            data={sensors}
            columns={[
              { key: "name", label: "Sensor Name" },
              { key: "code", label: "Sensor Code" },
              { key: "status", label: "Status" },
              { key: "lastSeen", label: "Last Seen" },
            ]}
          />
        );

      case "launch":
        return (
          <DataPage
            title="Launch Criteria"
            data={launchCriteria}
            columns={[
              { key: "name", label: "Criteria Name" },
              { key: "parameter_code", label: "Parameter" },
              { key: "operator", label: "Operator" },
              { key: "threshold_value", label: "Threshold" },
              { key: "unit", label: "Unit" },
              { key: "enabled", label: "Status" },
              { key: "description", label: "Description" },
            ]}
          />
        );

      default:
        return (
          <Overview
            summary={summary}
            history={historicalData}
          />
        );
    }
  };

  // ------------------------------------------------
  // APP UI
  // ------------------------------------------------

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* SIDEBAR */}

      <aside className="hidden w-64 shrink-0 border-r bg-white md:block">
        <div className="border-b px-5 py-6">
          <h1 className="text-xl font-bold text-blue-700">
            Global Weather
          </h1>

          <p className="mt-1 text-xs text-gray-500">
            Monitoring Dashboard
          </p>
        </div>

        <nav className="space-y-1 p-3">
          {navigation.map((item) => (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium ${
                activePage === item.id
                  ? "bg-blue-50 text-blue-700"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <span className="text-lg">
                {item.icon}
              </span>

              {item.label}
            </button>
          ))}
        </nav>

        <div className="mx-4 mt-6 rounded-lg bg-gray-50 p-3 text-xs text-gray-500">
          SDSC SHAR Weather Monitoring
        </div>
      </aside>

      {/* MAIN CONTENT */}

      <main className="min-w-0 flex-1">
        {/* HEADER */}

        <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-white px-5 py-4">
          <div>
            <p className="text-xs text-gray-500">
              Dashboard /
            </p>

            <h2 className="font-semibold text-gray-900">
              {
                navigation.find(
                  (item) => item.id === activePage
                )?.label
              }
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                apiConnected
                  ? "bg-green-500"
                  : "bg-red-500"
              }`}
            />

            <span className="text-xs text-gray-600">
              {apiConnected ? "API Connected" : "API Disconnected"}
            </span>
          </div>
        </header>

        {/* MOBILE NAVIGATION */}

        <div className="border-b bg-white p-2 md:hidden">
          <select
            value={activePage}
            onChange={(event) =>
              setActivePage(event.target.value)
            }
            className="w-full rounded-lg border p-2"
          >
            {navigation.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        {/* PAGE CONTENT */}

        <div className="p-4 md:p-7">
          {loading ? (
            <div className="flex min-h-64 items-center justify-center">
              <p className="text-gray-500">
                Loading weather dashboard...
              </p>
            </div>
          ) : (
            <>
              {apiError && (
                <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  {apiError}
                </div>
              )}

              {renderPage()}
            </>
          )}
        </div>
      </main>
    </div>
  );
}
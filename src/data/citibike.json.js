import { Storage } from "@google-cloud/storage";
import duckdb from "duckdb";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  MANHATTAN_BELOW_60_NEIGHBORHOODS,
  BROOKLYN_NEIGHBORHOODS
} from "../components/tools/citibike.js";

// Configuration
const BUCKET_NAME = "citibike-raw-data-1"; // Replace with your GCS bucket name
const FOLDER_PREFIX = "citibike/";           // Path/folder in bucket ending with '/'

async function run() {
  // 1. Create a temporary folder on disk for the 11 CSV files
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gcs-data-"));

  try {
    const storage = new Storage();
    const bucket = storage.bucket(BUCKET_NAME);

    // 2. List and download all CSV files from the bucket folder
    const [files] = await bucket.getFiles({ prefix: FOLDER_PREFIX });
    const csvFiles = files.filter((f) => f.name.endsWith(".csv"));

    if (csvFiles.length === 0) {
      throw new Error(`No CSV files found in gs://${BUCKET_NAME}/${FOLDER_PREFIX}`);
    }

    for (const file of csvFiles) {
      const fileName = path.basename(file.name);
      const destination = path.join(tempDir, fileName);
      await file.download({ destination });
    }

    // 3. Initialize DuckDB
    const db = new duckdb.Database(":memory:");
    const con = db.connect();
    console.error("DuckDB initialized.");

    // Helper to run DuckDB queries as Promises
    const query = (sql) =>
      new Promise((resolve, reject) => {
        con.all(sql, (err, rows) => (err ? reject(err) : resolve(rows)));
      });
    console.error("Running DuckDB query...");

    // 4. Query across ALL 11 CSV files simultaneously using DuckDB's glob pattern
    const globPath = path.join(tempDir, "*.csv").replace(/\\/g, "/");

    // The imported neighborhood sets define the intended study area. The
    // archival files contain coordinates rather than neighborhood labels, so
    // the SQL uses the corresponding borough bounding boxes.
    console.error(
      `Filtering to ${MANHATTAN_BELOW_60_NEIGHBORHOODS.size} Manhattan and ` +
      `${BROOKLYN_NEIGHBORHOODS.size} Brooklyn neighborhoods.`
    );

    const source = `read_csv_auto('${globPath}', UNION_BY_NAME=TRUE)`;
    const startInStudyArea = `
      (
        start_lat BETWEEN 40.679654 AND 40.769000
        AND start_lng BETWEEN -74.047222 AND -73.906769
      )
      OR
      (
        start_lat BETWEEN 40.550339 AND 40.739434
        AND start_lng BETWEEN -74.056688 AND -73.832945
      )
    `;
    const endInStudyArea = `
      (
        end_lat BETWEEN 40.679654 AND 40.769000
        AND end_lng BETWEEN -74.047222 AND -73.906769
      )
      OR
      (
        end_lat BETWEEN 40.550339 AND 40.739434
        AND end_lng BETWEEN -74.056688 AND -73.832945
      )
    `;
    const brooklynStart = `
      start_lat BETWEEN 40.550339 AND 40.739434
      AND start_lng BETWEEN -74.056688 AND -73.832945
    `;
    const manhattanEnd = `
      end_lat BETWEEN 40.679654 AND 40.769000
      AND end_lng BETWEEN -74.047222 AND -73.906769
    `;

    await query(`
      CREATE TEMP TABLE filtered_rides AS
      SELECT *
      FROM ${source}
      WHERE (${startInStudyArea}) AND (${endInStudyArea})
    `);

    const ridesByHour = await query(`
      WITH ride_counts AS (
        SELECT
          EXTRACT(YEAR FROM TRY_CAST(started_at AS TIMESTAMP))::INTEGER AS year,
          EXTRACT(HOUR FROM TRY_CAST(started_at AS TIMESTAMP))::INTEGER AS hour,
          COUNT(DISTINCT ride_id)::INTEGER AS rides
        FROM filtered_rides
        GROUP BY year, hour
      )
      SELECT years.year, hours.hour, COALESCE(ride_counts.rides, 0)::INTEGER AS rides
      FROM (VALUES (2024), (2025), (2026)) AS years(year)
      CROSS JOIN generate_series(0, 23) AS hours(hour)
      LEFT JOIN ride_counts USING (year, hour)
      ORDER BY years.year, hours.hour
    `);

    const topStations = await query(`
      WITH station_counts AS (
        SELECT
          EXTRACT(YEAR FROM TRY_CAST(started_at AS TIMESTAMP))::INTEGER AS year,
          'BROOKLYN_ORIGIN' AS station_type,
          start_station_id AS station_id,
          start_station_name AS station_name,
          AVG(start_lat)::DOUBLE AS latitude,
          AVG(start_lng)::DOUBLE AS longitude,
          COUNT(DISTINCT ride_id)::INTEGER AS rides
        FROM ${source}
        WHERE (${brooklynStart})
        GROUP BY year, station_id, station_name
        UNION ALL
        SELECT
          EXTRACT(YEAR FROM TRY_CAST(started_at AS TIMESTAMP))::INTEGER AS year,
          'MANHATTAN_DESTINATION' AS station_type,
          end_station_id AS station_id,
          end_station_name AS station_name,
          AVG(end_lat)::DOUBLE AS latitude,
          AVG(end_lng)::DOUBLE AS longitude,
          COUNT(DISTINCT ride_id)::INTEGER AS rides
        FROM ${source}
        WHERE (${manhattanEnd})
        GROUP BY year, station_id, station_name
      ),
      ranked AS (
        SELECT
          *,
          ROW_NUMBER() OVER (
            PARTITION BY year, station_type
            ORDER BY rides DESC, station_name
          )::INTEGER AS rank
        FROM station_counts
      )
      SELECT year, station_type, rank, station_id, station_name,
        latitude, longitude, rides
      FROM ranked
      WHERE rank <= 10
      ORDER BY year, station_type, rank
    `);

    const data = {
      ridesByHour,
      topStations
    };
    console.error(`Query results prepared for ${Object.keys(data).length} datasets.`);

    // Output JSON to stdout so Observable Framework writes it to the data file.
    process.stdout.write(JSON.stringify(data, (_, value) =>
      typeof value === "bigint" ? Number(value) : value
    ));

  } finally {
    // Clean up temporary local files
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
}

run().catch((err) => {
  console.error("Data Loader Error:", err);
  process.exit(1);
});
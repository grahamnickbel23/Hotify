import mongoose from "mongoose";
import path from "path";
import fs from "fs/promises";
import dotenv from "dotenv";

import songModel from "./src/model/song Model.js";

dotenv.config();

const MONGO_URI = process.env.MONGO_URL;

// Convert ISO 8601 duration into seconds
function parseDuration(duration) {
    if (!duration) return null;

    const regex =
        /^P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/;

    const match = duration.match(regex);

    if (!match) return null;

    const days = Number(match[1] || 0);
    const hours = Number(match[2] || 0);
    const minutes = Number(match[3] || 0);
    const seconds = Number(match[4] || 0);

    return (
        days * 86400 +
        hours * 3600 +
        minutes * 60 +
        seconds
    );
}

// Extract duration from MPD
function extractDuration(mpdContent) {
    const match = mpdContent.match(
        /<MPD\b[^>]*\bmediaPresentationDuration\s*=\s*["']([^"']+)["']/i
    );

    if (!match) return null;

    return parseDuration(match[1]);
}

async function migrate() {

    if (!MONGO_URI) {
        throw new Error("MONGO_URL is missing from environment variables");
    }

    await mongoose.connect(MONGO_URI);

    console.log("Connected to MongoDB");

    // Fetch ONLY songs without a valid existing duration
    const songs = await songModel.find({
        $or: [
            { length: { $exists: false } },
            { length: null },
            { length: 0 }
        ]
    })
    .select("_id title url length")
    .lean();

    console.log(`Found ${songs.length} songs without duration`);

    let updated = 0;
    let failed = 0;
    let skipped = 0;

    for (const song of songs) {

        try {

            if (!song.url) {
                console.log(`[SKIP] ${song.title}: Missing URL`);
                skipped++;
                continue;
            }

            const songFolder = song.url.split("/")[2];

            if (!songFolder) {
                console.log(`[SKIP] ${song.title}: Invalid URL`);
                skipped++;
                continue;
            }

            const manifestPath = path.join(
                process.cwd(),
                "media",
                songFolder,
                "manifest.mpd"
            );

            const mpdContent = await fs.readFile(manifestPath, "utf8");

            const duration = extractDuration(mpdContent);

            if (duration === null || !Number.isFinite(duration) || duration <= 0) {
                console.log(`[SKIP] ${song.title}: Invalid or missing duration`);
                skipped++;
                continue;
            }

            // Double-check before updating: never overwrite an existing duration
            const result = await songModel.updateOne(
                {
                    _id: song._id,
                    $or: [
                        { length: { $exists: false } },
                        { length: null },
                        { length: 0 }
                    ]
                },
                {
                    $set: { length: duration }
                }
            );

            if (result.modifiedCount === 1) {
                console.log(
                    `[UPDATED] ${song.title}: ${duration.toFixed(2)} seconds`
                );
                updated++;
            } else {
                console.log(`[SKIP] ${song.title}: Duration already populated`);
                skipped++;
            }

        } catch (error) {
            console.error(`[FAILED] ${song.title}: ${error.message}`);
            failed++;
        }
    }

    console.log("\n========== MIGRATION REPORT ==========");
    console.log(`Total processed: ${songs.length}`);
    console.log(`Updated: ${updated}`);
    console.log(`Skipped: ${skipped}`);
    console.log(`Failed: ${failed}`);
    console.log("======================================");

    await mongoose.disconnect();
}

migrate().catch(async error => {
    console.error("Migration error:", error);

    await mongoose.disconnect();
    process.exitCode = 1;
});

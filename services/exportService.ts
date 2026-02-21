/**
 * Export Service
 * Provides CSV and JSON export functionality for sales, menu, and reviews data
 * Uses expo-print for file generation and expo-sharing for sharing
 */

import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { logger } from "@/utils/logger";
import {
  getRestaurantMenuOffline,
  MenuCategoryWithItems,
  MenuItem,
} from "./menuService";
import { getRestaurantReviews, Review } from "./reviewsService";
import {
  DailySummary,
  getSalesByDateRange,
  TopSellerItem,
} from "./salesService";

// Export format types
export type ExportFormat = "csv" | "json";

// Export data types
export interface SalesExportData {
  dailySummaries: DailySummary[];
  topSellers: TopSellerItem[];
  dateRange: { start: string; end: string };
  restaurantName?: string;
}

export interface MenuExportData {
  items: MenuItem[];
  restaurantName?: string;
  exportDate: string;
}

export interface ReviewsExportData {
  reviews: Review[];
  stats: {
    averageRating: number;
    totalReviews: number;
    ratingDistribution: Record<number, number>;
  };
  restaurantName?: string;
}

// CSV conversion utilities
const escapeCsvValue = (value: unknown): string => {
  if (value === null || value === undefined) return "";
  const str = String(value);
  // Escape quotes and wrap in quotes if contains comma, quote, or newline
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

type CsvColumn<T> = { key: keyof T; header: string };

const arrayToCsv = <T extends object>(
  data: T[],
  columns: CsvColumn<T>[]
): string => {
  if (data.length === 0) return "";

  const headerRow = columns.map((col) => escapeCsvValue(col.header)).join(",");
  const dataRows = data.map((row) =>
    columns.map((col) => escapeCsvValue(row[col.key])).join(",")
  );

  return [headerRow, ...dataRows].join("\n");
};

/**
 * Generate HTML that will be converted to a downloadable file
 */
const generateDownloadableHtml = (
  content: string,
  filename: string,
  _contentType: string
): string => {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>${filename}</title>
        <style>
          body { font-family: monospace; white-space: pre-wrap; padding: 20px; }
          .header { font-weight: bold; margin-bottom: 20px; }
        </style>
      </head>
      <body>
        <div class="header">File: ${filename}</div>
        <div>${content.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
      </body>
    </html>
  `;
};

/**
 * Export sales data to CSV or JSON
 */
export const exportSalesData = async (
  diningSpotId: string,
  startDate: string,
  endDate: string,
  format: ExportFormat = "csv",
  restaurantName?: string
): Promise<{ success: boolean; filePath?: string; error?: string }> => {
  try {
    // Fetch sales data
    const dailySummaries = await getSalesByDateRange(
      diningSpotId,
      startDate,
      endDate
    );

    const exportData: SalesExportData = {
      dailySummaries,
      topSellers: [], // Will be populated if needed
      dateRange: { start: startDate, end: endDate },
      restaurantName,
    };

    let content: string;
    let fileName: string;

    if (format === "json") {
      content = JSON.stringify(exportData, null, 2);
      fileName = `sales_${startDate}_to_${endDate}.json`;
    } else {
      // CSV format - map to flat objects
      const flatData = dailySummaries.map((d) => ({
        date: d.date,
        totalTransactions: d.totalTransactions,
        totalRevenue: d.totalRevenue,
        totalItemsSold: d.totalItemsSold,
        averageOrderValue: d.averageOrderValue,
      }));

      const csvData = arrayToCsv(flatData, [
        { key: "date", header: "Date" },
        { key: "totalTransactions", header: "Transactions" },
        { key: "totalRevenue", header: "Total Revenue (₱)" },
        { key: "totalItemsSold", header: "Items Sold" },
        { key: "averageOrderValue", header: "Avg Order Value (₱)" },
      ]);

      // Add metadata header
      const metadata = [
        `# Sales Report`,
        `# Restaurant: ${restaurantName || "Unknown"}`,
        `# Period: ${startDate} to ${endDate}`,
        `# Generated: ${new Date().toISOString()}`,
        "",
      ].join("\n");

      content = metadata + csvData;
      fileName = `sales_${startDate}_to_${endDate}.csv`;
    }

    // Generate HTML and share as file
    const html = generateDownloadableHtml(
      content,
      fileName,
      format === "json" ? "application/json" : "text/csv"
    );
    const { uri } = await Print.printToFileAsync({ html, base64: false });

    // Share the file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: format === "json" ? "application/json" : "text/csv",
        dialogTitle: `Export Sales Data`,
        UTI:
          format === "json"
            ? "public.json"
            : "public.comma-separated-values-text",
      });
    }

    logger.info(`[Export] Sales data exported: ${fileName}`);
    return { success: true, filePath: uri };
  } catch (error) {
    logger.error("[Export] Failed to export sales data:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Export failed",
    };
  }
};

/**
 * Export menu data to CSV or JSON
 */
export const exportMenuData = async (
  diningSpotId: string,
  format: ExportFormat = "csv",
  restaurantName?: string
): Promise<{ success: boolean; filePath?: string; error?: string }> => {
  try {
    // Fetch menu items (flattened from categories)
    const categories = await getRestaurantMenuOffline(diningSpotId);
    const items: MenuItem[] = categories.flatMap(
      (cat: MenuCategoryWithItems) => cat.items
    );

    const exportData: MenuExportData = {
      items,
      restaurantName,
      exportDate: new Date().toISOString(),
    };

    let content: string;
    let fileName: string;

    if (format === "json") {
      content = JSON.stringify(exportData, null, 2);
      fileName = `menu_${new Date().toISOString().split("T")[0]}.json`;
    } else {
      // CSV format - map to flat objects
      const flatData = items.map((item) => ({
        name: item.name,
        description: item.description || "",
        price: item.price,
        isAvailable: item.is_available ? "Yes" : "No",
        isPopular: item.is_popular ? "Yes" : "No",
        calories: item.calories || "",
        protein: item.protein_g || "",
        carbs: item.carbs_g || "",
        fat: item.fat_g || "",
      }));

      const csvData = arrayToCsv(flatData, [
        { key: "name", header: "Item Name" },
        { key: "description", header: "Description" },
        { key: "price", header: "Price (₱)" },
        { key: "isAvailable", header: "Available" },
        { key: "isPopular", header: "Popular" },
        { key: "calories", header: "Calories" },
        { key: "protein", header: "Protein (g)" },
        { key: "carbs", header: "Carbs (g)" },
        { key: "fat", header: "Fat (g)" },
      ]);

      // Add metadata header
      const metadata = [
        `# Menu Export`,
        `# Restaurant: ${restaurantName || "Unknown"}`,
        `# Items: ${items.length}`,
        `# Generated: ${new Date().toISOString()}`,
        "",
      ].join("\n");

      content = metadata + csvData;
      fileName = `menu_${new Date().toISOString().split("T")[0]}.csv`;
    }

    // Generate HTML and share as file
    const html = generateDownloadableHtml(
      content,
      fileName,
      format === "json" ? "application/json" : "text/csv"
    );
    const { uri } = await Print.printToFileAsync({ html, base64: false });

    // Share the file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: format === "json" ? "application/json" : "text/csv",
        dialogTitle: `Export Menu Data`,
        UTI:
          format === "json"
            ? "public.json"
            : "public.comma-separated-values-text",
      });
    }

    logger.info(`[Export] Menu data exported: ${fileName}`);
    return { success: true, filePath: uri };
  } catch (error) {
    logger.error("[Export] Failed to export menu data:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Export failed",
    };
  }
};

/**
 * Export reviews data to CSV or JSON
 */
export const exportReviewsData = async (
  diningSpotId: string,
  format: ExportFormat = "csv",
  restaurantName?: string
): Promise<{ success: boolean; filePath?: string; error?: string }> => {
  try {
    // Fetch reviews
    const reviewsResult = await getRestaurantReviews(diningSpotId);
    const reviews = reviewsResult.data;

    // Calculate stats
    const ratingDistribution: Record<number, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
    let totalRating = 0;

    for (const review of reviews) {
      const rating = Math.round(review.rating);
      ratingDistribution[rating] = (ratingDistribution[rating] || 0) + 1;
      totalRating += review.rating;
    }

    const averageRating = reviews.length > 0 ? totalRating / reviews.length : 0;

    const exportData: ReviewsExportData = {
      reviews: reviews as Review[],
      stats: {
        averageRating,
        totalReviews: reviews.length,
        ratingDistribution,
      },
      restaurantName,
    };

    let content: string;
    let fileName: string;

    if (format === "json") {
      content = JSON.stringify(exportData, null, 2);
      fileName = `reviews_${new Date().toISOString().split("T")[0]}.json`;
    } else {
      // CSV format - map to flat objects
      const flatData = reviews.map((review) => ({
        date: review.created_at?.split("T")[0] || "",
        rating: review.rating,
        comment: review.comment || "",
        userName: review.user_name || "Anonymous",
        helpful: 0, // helpful_votes not available in ReviewWithProfile
      }));

      const csvData = arrayToCsv(flatData, [
        { key: "date", header: "Date" },
        { key: "rating", header: "Rating" },
        { key: "comment", header: "Comment" },
        { key: "userName", header: "User" },
        { key: "helpful", header: "Helpful Votes" },
      ]);

      // Add metadata header with stats
      const metadata = [
        `# Reviews Export`,
        `# Restaurant: ${restaurantName || "Unknown"}`,
        `# Total Reviews: ${reviews.length}`,
        `# Average Rating: ${averageRating.toFixed(2)}`,
        `# Rating Distribution: 5★(${ratingDistribution[5]}) 4★(${ratingDistribution[4]}) 3★(${ratingDistribution[3]}) 2★(${ratingDistribution[2]}) 1★(${ratingDistribution[1]})`,
        `# Generated: ${new Date().toISOString()}`,
        "",
      ].join("\n");

      content = metadata + csvData;
      fileName = `reviews_${new Date().toISOString().split("T")[0]}.csv`;
    }

    // Generate HTML and share as file
    const html = generateDownloadableHtml(
      content,
      fileName,
      format === "json" ? "application/json" : "text/csv"
    );
    const { uri } = await Print.printToFileAsync({ html, base64: false });

    // Share the file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: format === "json" ? "application/json" : "text/csv",
        dialogTitle: `Export Reviews Data`,
        UTI:
          format === "json"
            ? "public.json"
            : "public.comma-separated-values-text",
      });
    }

    logger.info(`[Export] Reviews data exported: ${fileName}`);
    return { success: true, filePath: uri };
  } catch (error) {
    logger.error("[Export] Failed to export reviews data:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Export failed",
    };
  }
};

/**
 * Export all data as a combined report (JSON only)
 */
export const exportFullReport = async (
  diningSpotId: string,
  startDate: string,
  endDate: string,
  restaurantName?: string
): Promise<{ success: boolean; filePath?: string; error?: string }> => {
  try {
    // Fetch all data in parallel
    const [salesData, menuCategories, reviewsResult] = await Promise.all([
      getSalesByDateRange(diningSpotId, startDate, endDate),
      getRestaurantMenuOffline(diningSpotId),
      getRestaurantReviews(diningSpotId),
    ]);
    const reviews = reviewsResult.data;

    const menuItems: MenuItem[] = menuCategories.flatMap(
      (cat: MenuCategoryWithItems) => cat.items
    );

    // Calculate review stats
    const ratingDistribution: Record<number, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
    let totalRating = 0;

    for (const review of reviews) {
      const rating = Math.round(review.rating);
      ratingDistribution[rating] = (ratingDistribution[rating] || 0) + 1;
      totalRating += review.rating;
    }

    const averageRating = reviews.length > 0 ? totalRating / reviews.length : 0;

    const fullReport = {
      metadata: {
        restaurantName: restaurantName || "Unknown",
        exportDate: new Date().toISOString(),
        reportPeriod: { start: startDate, end: endDate },
      },
      sales: {
        dailySummaries: salesData,
        totalRevenue: salesData.reduce(
          (sum: number, d: DailySummary) => sum + d.totalRevenue,
          0
        ),
        totalTransactions: salesData.reduce(
          (sum: number, d: DailySummary) => sum + d.totalTransactions,
          0
        ),
        totalItemsSold: salesData.reduce(
          (sum: number, d: DailySummary) => sum + d.totalItemsSold,
          0
        ),
      },
      menu: {
        items: menuItems,
        totalItems: menuItems.length,
        availableItems: menuItems.filter((i: MenuItem) => i.is_available)
          .length,
        averagePrice:
          menuItems.length > 0
            ? menuItems.reduce((sum: number, i: MenuItem) => sum + i.price, 0) /
              menuItems.length
            : 0,
      },
      reviews: {
        reviews,
        stats: {
          averageRating,
          totalReviews: reviews.length,
          ratingDistribution,
        },
      },
    };

    const content = JSON.stringify(fullReport, null, 2);
    const fileName = `full_report_${startDate}_to_${endDate}.json`;

    // Generate HTML and share as file
    const html = generateDownloadableHtml(
      content,
      fileName,
      "application/json"
    );
    const { uri } = await Print.printToFileAsync({ html, base64: false });

    // Share the file
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri, {
        mimeType: "application/json",
        dialogTitle: `Export Full Report`,
        UTI: "public.json",
      });
    }

    logger.info(`[Export] Full report exported: ${fileName}`);
    return { success: true, filePath: uri };
  } catch (error) {
    logger.error("[Export] Failed to export full report:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Export failed",
    };
  }
};

/**
 * Generate shareable text summary for quick sharing
 */
export const generateSalesSummaryText = (
  dailySummaries: DailySummary[],
  restaurantName?: string,
  dateRange?: { start: string; end: string }
): string => {
  const totalRevenue = dailySummaries.reduce(
    (sum, d) => sum + d.totalRevenue,
    0
  );
  const totalTransactions = dailySummaries.reduce(
    (sum, d) => sum + d.totalTransactions,
    0
  );
  const totalItems = dailySummaries.reduce(
    (sum, d) => sum + d.totalItemsSold,
    0
  );
  const avgOrder = totalTransactions > 0 ? totalRevenue / totalTransactions : 0;

  const lines = [
    `Sales Summary${restaurantName ? ` - ${restaurantName}` : ""}`,
    "",
    dateRange ? `Period: ${dateRange.start} to ${dateRange.end}` : "",
    "",
    `Total Revenue: ₱${totalRevenue.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`,
    `Transactions: ${totalTransactions}`,
    `Items Sold: ${totalItems}`,
    `Avg Order: ₱${avgOrder.toLocaleString("en-PH", { minimumFractionDigits: 2 })}`,
    "",
    `Generated via BudgetWise`,
  ];

  return lines.filter(Boolean).join("\n");
};

/**
 * Check if sharing is available on this platform
 */
export const isExportAvailable = async (): Promise<boolean> => {
  try {
    return await Sharing.isAvailableAsync();
  } catch {
    return false;
  }
};

import { ThemedText } from "@/components/ui/ThemedComponents";
import { useThemeCompat as useTheme } from "@/stores/themeStore";
import {
  VisitFeedbackRecord,
  VisitFeedbackSummary,
} from "@/services/visitFeedbackService";
import React from "react";
import { StyleSheet, View } from "react-native";

interface VisitFeedbackInsightsProps {
  summary: VisitFeedbackSummary;
  recent: VisitFeedbackRecord[];
}

function PercentBar({
  label,
  count,
  total,
  color,
}: {
  label: string;
  count: number;
  total: number;
  color: string;
}) {
  const { theme } = useTheme();
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <View style={styles.barBlock}>
      <View style={styles.barHeader}>
        <ThemedText variant="small" weight="semiBold">
          {label}
        </ThemedText>
        <ThemedText variant="small" color="secondary">
          {count} ({pct}%)
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: theme.colors.border }]}>
        <View
          style={[
            styles.fill,
            { width: `${pct}%`, backgroundColor: color },
          ]}
        />
      </View>
    </View>
  );
}

function RatingBars({
  title,
  data,
  total,
}: {
  title: string;
  data: Record<string, number>;
  total: number;
}) {
  const { theme } = useTheme();
  return (
    <View
      style={[
        styles.questionCard,
        {
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.backgroundSecondary,
        },
      ]}
    >
      <ThemedText variant="body" weight="semiBold" style={{ marginBottom: 10 }}>
        {title}
      </ThemedText>
      {[5, 4, 3, 2, 1].map((score) => (
        <PercentBar
          key={score}
          label={`${score} star`}
          count={data[String(score)] || 0}
          total={total}
          color="#4CAF50"
        />
      ))}
    </View>
  );
}

function DateBars({ dateBreakdown }: { dateBreakdown: Record<string, number> }) {
  const { theme } = useTheme();
  const sortedDates = Object.keys(dateBreakdown).sort((a, b) => b.localeCompare(a));
  const maxCount = sortedDates.reduce(
    (max, date) => Math.max(max, dateBreakdown[date] || 0),
    0,
  );

  return (
    <View
      style={[
        styles.questionCard,
        {
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.backgroundSecondary,
        },
      ]}
    >
      <ThemedText variant="body" weight="semiBold" style={{ marginBottom: 10 }}>
        Date of visit
      </ThemedText>
      {sortedDates.length === 0 ? (
        <ThemedText variant="small" color="secondary">
          No date data yet.
        </ThemedText>
      ) : (
        sortedDates.slice(0, 10).map((date) => {
          const count = dateBreakdown[date] || 0;
          const pct = maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;
          return (
            <View key={date} style={styles.barBlock}>
              <View style={styles.barHeader}>
                <ThemedText variant="small" weight="semiBold">
                  {date}
                </ThemedText>
                <ThemedText variant="small" color="secondary">
                  {count}
                </ThemedText>
              </View>
              <View
                style={[styles.track, { backgroundColor: theme.colors.backgroundTertiary }]}
              >
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${pct}%`,
                      backgroundColor: theme.colors.purple,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

export default function VisitFeedbackInsights({
  summary,
  recent,
}: VisitFeedbackInsightsProps) {
  const { theme, isDark } = useTheme();
  const accentPositive = isDark ? theme.colors.success : "#43A047";
  const accentNegative = isDark ? theme.colors.error : "#E53935";
  const accentInfo = isDark ? theme.colors.info : "#1E88E5";
  const recentWithComments = recent
    .filter((r) => !!r.comment || !!r.best_part)
    .slice(0, 5);

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface }]}>
      <ThemedText variant="body" weight="semiBold" style={styles.sectionLabel}>
        Visit Feedback (Survey Insights)
      </ThemedText>

      <View style={styles.kpiRow}>
        <View style={styles.kpi}>
          <ThemedText variant="h4" weight="bold">
            {summary.totalResponses}
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            Total responses
          </ThemedText>
        </View>
        <View style={styles.kpi}>
          <ThemedText variant="h4" weight="bold">
            {summary.avgOverall.toFixed(1)}
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            Avg overall
          </ThemedText>
        </View>
        <View style={styles.kpi}>
          <ThemedText variant="h4" weight="bold">
            {summary.totalResponses > 0
              ? Math.round((summary.recommendYes / summary.totalResponses) * 100)
              : 0}
            %
          </ThemedText>
          <ThemedText variant="small" color="secondary">
            Recommend
          </ThemedText>
        </View>
      </View>

      <View
        style={[
          styles.questionCard,
          {
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.backgroundSecondary,
          },
        ]}
      >
        <ThemedText variant="body" weight="semiBold" style={{ marginBottom: 10 }}>
          Did they enjoy it?
        </ThemedText>
        <PercentBar
          label="Yes"
          count={summary.enjoyedYes}
          total={summary.totalResponses}
          color={accentPositive}
        />
        <PercentBar
          label="No"
          count={Math.max(summary.totalResponses - summary.enjoyedYes, 0)}
          total={summary.totalResponses}
          color={accentNegative}
        />
      </View>

      <View
        style={[
          styles.questionCard,
          {
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.backgroundSecondary,
          },
        ]}
      >
        <ThemedText variant="body" weight="semiBold" style={{ marginBottom: 10 }}>
          Would recommend
        </ThemedText>
        <PercentBar
          label="Yes"
          count={summary.recommendYes}
          total={summary.totalResponses}
          color={accentInfo}
        />
        <PercentBar
          label="No"
          count={Math.max(summary.totalResponses - summary.recommendYes, 0)}
          total={summary.totalResponses}
          color={accentNegative}
        />
      </View>

      <RatingBars
        title="Overall quality"
        data={summary.ratingBreakdown.overall}
        total={summary.totalResponses}
      />
      <RatingBars
        title="Value for money"
        data={summary.ratingBreakdown.value}
        total={summary.totalResponses}
      />
      <RatingBars
        title="Staff / service"
        data={summary.ratingBreakdown.service}
        total={summary.totalResponses}
      />
      <DateBars dateBreakdown={summary.dateBreakdown} />

      <View
        style={[
          styles.questionCard,
          {
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.backgroundSecondary,
          },
        ]}
      >
        <ThemedText variant="body" weight="semiBold" style={{ marginBottom: 10 }}>
          Latest comments
        </ThemedText>
        {recentWithComments.length === 0 ? (
          <ThemedText variant="small" color="secondary">
            No comments yet.
          </ThemedText>
        ) : (
          recentWithComments.map((r) => (
            <View
              key={r.id}
              style={[styles.commentRow, { borderBottomColor: theme.colors.border }]}
            >
              <ThemedText variant="small" weight="semiBold">
                {r.visit_date} • {r.would_recommend ? "Recommend" : "Not recommend"}
              </ThemedText>
              {!!r.best_part && (
                <ThemedText variant="small" color="secondary">
                  Best part: {r.best_part}
                </ThemedText>
              )}
              {!!r.comment && (
                <ThemedText variant="small" color="secondary">
                  {r.comment}
                </ThemedText>
              )}
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 20, marginBottom: 20 },
  sectionLabel: { marginBottom: 14, fontSize: 16 },
  kpiRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  kpi: { alignItems: "center", flex: 1 },
  questionCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  barBlock: { marginBottom: 8 },
  barHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  track: { height: 8, borderRadius: 999, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 999 },
  commentRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    gap: 4,
  },
});

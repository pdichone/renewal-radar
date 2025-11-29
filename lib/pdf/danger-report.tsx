import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";

// Define styles
const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: "Helvetica",
  },
  header: {
    marginBottom: 30,
    borderBottom: "2px solid #ef4444",
    paddingBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#1e293b",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: "#64748b",
  },
  date: {
    fontSize: 12,
    color: "#94a3b8",
    marginTop: 8,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#1e293b",
    marginBottom: 12,
    backgroundColor: "#f1f5f9",
    padding: 8,
  },
  summaryGrid: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  summaryBox: {
    flex: 1,
    padding: 12,
    borderRadius: 4,
  },
  summaryBoxRed: {
    backgroundColor: "#fef2f2",
    borderLeft: "3px solid #ef4444",
  },
  summaryBoxOrange: {
    backgroundColor: "#fff7ed",
    borderLeft: "3px solid #f97316",
  },
  summaryBoxBlue: {
    backgroundColor: "#eff6ff",
    borderLeft: "3px solid #3b82f6",
  },
  summaryNumber: {
    fontSize: 24,
    fontWeight: "bold",
  },
  summaryLabel: {
    fontSize: 10,
    color: "#64748b",
    marginTop: 2,
  },
  table: {
    marginTop: 8,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#1e293b",
    padding: 8,
  },
  tableHeaderCell: {
    fontSize: 10,
    fontWeight: "bold",
    color: "#ffffff",
  },
  tableRow: {
    flexDirection: "row",
    borderBottom: "1px solid #e2e8f0",
    padding: 8,
  },
  tableRowAlt: {
    backgroundColor: "#f8fafc",
  },
  tableCell: {
    fontSize: 9,
    color: "#334155",
  },
  severityHigh: {
    color: "#dc2626",
    fontWeight: "bold",
  },
  severityMedium: {
    color: "#ea580c",
    fontWeight: "bold",
  },
  severityLow: {
    color: "#ca8a04",
  },
  badge: {
    padding: "2px 6px",
    borderRadius: 2,
    fontSize: 8,
    fontWeight: "bold",
  },
  badgeDiscontinued: {
    backgroundColor: "#fef2f2",
    color: "#dc2626",
  },
  badgePremiumHike: {
    backgroundColor: "#fff7ed",
    color: "#ea580c",
  },
  badgeCountyExit: {
    backgroundColor: "#fef2f2",
    color: "#dc2626",
  },
  footer: {
    position: "absolute",
    bottom: 30,
    left: 40,
    right: 40,
    fontSize: 9,
    color: "#94a3b8",
    textAlign: "center",
    borderTop: "1px solid #e2e8f0",
    paddingTop: 10,
  },
  col1: { width: "15%" },
  col2: { width: "20%" },
  col3: { width: "15%" },
  col4: { width: "15%" },
  col5: { width: "35%" },
});

interface DangerFlag {
  clientName: string;
  dangerType: string;
  severity: number;
  carrier: string;
  planName: string;
  description: string;
  state: string;
  countyName: string;
}

interface Summary {
  totalClients: number;
  clientsAtRisk: number;
  byType: {
    discontinued: number;
    premiumHike: number;
    countyExit: number;
  };
}

interface DangerReportProps {
  flags: DangerFlag[];
  summary: Summary;
  generatedAt: string;
}

export function DangerReportPDF({ flags, summary, generatedAt }: DangerReportProps) {
  const getSeverityText = (severity: number) => {
    switch (severity) {
      case 3:
        return "HIGH";
      case 2:
        return "MEDIUM";
      default:
        return "LOW";
    }
  };

  const getSeverityStyle = (severity: number) => {
    switch (severity) {
      case 3:
        return styles.severityHigh;
      case 2:
        return styles.severityMedium;
      default:
        return styles.severityLow;
    }
  };

  const getDangerTypeLabel = (type: string) => {
    switch (type) {
      case "discontinued":
        return "DISCONTINUED";
      case "premium_hike":
        return "PREMIUM HIKE";
      case "county_exit":
        return "COUNTY EXIT";
      default:
        return type.toUpperCase();
    }
  };

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>RenewalRadar Danger Report</Text>
          <Text style={styles.subtitle}>2025-2026 Renewal Season Analysis</Text>
          <Text style={styles.date}>Generated: {generatedAt}</Text>
        </View>

        {/* Summary Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Executive Summary</Text>
          <View style={styles.summaryGrid}>
            <View style={[styles.summaryBox, styles.summaryBoxRed]}>
              <Text style={[styles.summaryNumber, { color: "#dc2626" }]}>
                {summary.clientsAtRisk}
              </Text>
              <Text style={styles.summaryLabel}>Clients at Risk</Text>
            </View>
            <View style={[styles.summaryBox, styles.summaryBoxOrange]}>
              <Text style={[styles.summaryNumber, { color: "#ea580c" }]}>
                {summary.byType.premiumHike}
              </Text>
              <Text style={styles.summaryLabel}>Premium Hikes &gt;20%</Text>
            </View>
            <View style={[styles.summaryBox, styles.summaryBoxBlue]}>
              <Text style={[styles.summaryNumber, { color: "#3b82f6" }]}>
                {summary.totalClients}
              </Text>
              <Text style={styles.summaryLabel}>Total Clients</Text>
            </View>
          </View>
        </View>

        {/* Danger Type Breakdown */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Issues by Type</Text>
          <View style={{ flexDirection: "row", gap: 20 }}>
            <Text style={{ fontSize: 11 }}>
              <Text style={{ fontWeight: "bold" }}>Discontinued Plans: </Text>
              {summary.byType.discontinued}
            </Text>
            <Text style={{ fontSize: 11 }}>
              <Text style={{ fontWeight: "bold" }}>Premium Hikes: </Text>
              {summary.byType.premiumHike}
            </Text>
            <Text style={{ fontSize: 11 }}>
              <Text style={{ fontWeight: "bold" }}>County Exits: </Text>
              {summary.byType.countyExit}
            </Text>
          </View>
        </View>

        {/* Flagged Clients Table */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Flagged Clients ({flags.length})</Text>
          <View style={styles.table}>
            {/* Table Header */}
            <View style={styles.tableHeader}>
              <Text style={[styles.tableHeaderCell, styles.col1]}>Severity</Text>
              <Text style={[styles.tableHeaderCell, styles.col2]}>Client</Text>
              <Text style={[styles.tableHeaderCell, styles.col3]}>Type</Text>
              <Text style={[styles.tableHeaderCell, styles.col4]}>Carrier</Text>
              <Text style={[styles.tableHeaderCell, styles.col5]}>Details</Text>
            </View>

            {/* Table Rows */}
            {flags.slice(0, 30).map((flag, index) => (
              <View
                key={index}
                style={[styles.tableRow, index % 2 === 1 ? styles.tableRowAlt : {}]}
              >
                <Text style={[styles.tableCell, styles.col1, getSeverityStyle(flag.severity)]}>
                  {getSeverityText(flag.severity)}
                </Text>
                <View style={styles.col2}>
                  <Text style={styles.tableCell}>{flag.clientName}</Text>
                  <Text style={[styles.tableCell, { fontSize: 8, color: "#94a3b8" }]}>
                    {flag.countyName}, {flag.state}
                  </Text>
                </View>
                <Text style={[styles.tableCell, styles.col3]}>
                  {getDangerTypeLabel(flag.dangerType)}
                </Text>
                <Text style={[styles.tableCell, styles.col4, { textTransform: "capitalize" }]}>
                  {flag.carrier}
                </Text>
                <Text style={[styles.tableCell, styles.col5]}>{flag.description}</Text>
              </View>
            ))}

            {flags.length > 30 && (
              <View style={styles.tableRow}>
                <Text style={[styles.tableCell, { fontStyle: "italic" }]}>
                  ... and {flags.length - 30} more clients
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Footer */}
        <Text style={styles.footer}>
          RenewalRadar | Confidential Broker Report | Page 1
        </Text>
      </Page>
    </Document>
  );
}

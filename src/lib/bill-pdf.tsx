import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { BillSheetData } from "./bill";

// Draws the same bill as src/components/BillSheet.tsx. Runs in plain Node, with the PDF's built-in Helvetica.

const GRAY = "#5f6760", RED = "#a93a28";
const c = StyleSheet.create({
  page: { paddingVertical: 48, paddingHorizontal: 46, fontFamily: "Helvetica", fontSize: 10, color: "#000" },
  title: { fontFamily: "Helvetica-Bold", fontSize: 15, paddingBottom: 7, borderBottomWidth: 1.5, borderColor: "#000", marginBottom: 16 },
  row: { flexDirection: "row", marginBottom: 4, paddingHorizontal: 3 },
  label: { width: 115 },
  grow: { flex: 1 },
  figure: { width: 125, color: GRAY },
  section: { borderTopWidth: 1, borderStyle: "dotted", borderColor: "#343a35", marginTop: 12, paddingTop: 6 },
  heading: { fontFamily: "Helvetica-Bold", marginBottom: 12 },
  total: { fontFamily: "Helvetica-Bold", fontSize: 13, color: RED },
  small: { fontSize: 8, color: GRAY, marginBottom: 2 },
  tagline: { fontFamily: "Helvetica-Bold", fontSize: 11, color: "#44667f", textAlign: "center", marginTop: 28 },
});

/** The built-in fonts only have Western European letters: ñ and m³ are fine, ₱ and emoji aren't. */
const plain = (s: string) => s.replace(/₱\s?/g, "PHP ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
  .normalize("NFC").replace(/[^\x20-\x7e\xa0-\xff]/gu, (ch) => { const base = ch.normalize("NFD").replace(/\p{M}/gu, ""); return /^[\x20-\x7e]+$/.test(base) ? base : ""; });

const Facts = ({ rows }: { rows: string[][] }) => rows.map(([k, v]) => (
  <View key={k} style={c.row}><Text style={c.label}>{plain(k)}</Text><Text style={c.grow}>: {plain(v)}</Text></View>
));

export function billPdf(s: BillSheetData): Promise<Buffer> {
  return renderToBuffer(
    <Document title={plain(s.title)} creator="Athom" producer="Athom">
      <Page size="A4" style={c.page}>
        <Text style={c.title}>{plain(s.title)}</Text>
        <Facts rows={s.about} />
        <View style={c.section}><Text style={c.heading}>Metering Information</Text><Facts rows={s.metering} /></View>
        <View style={c.section}>
          <Text style={c.heading}>Billing Summary</Text>
          {s.summary.map(([k, v]) => <View key={k} style={c.row}><Text style={c.grow}>{k}</Text><Text style={c.figure}>{v}</Text></View>)}
        </View>
        <View style={c.section}>
          <View style={c.row}><Text style={[c.grow, c.total]}>TOTAL AMOUNT DUE</Text><Text style={[c.figure, c.total]}>{s.total}</Text></View>
          {s.due && <View style={c.row}><Text style={c.grow}>Payment due date</Text><Text style={c.figure}>{s.due}</Text></View>}
          {s.paid && <View style={c.row}><Text style={c.grow}>Status</Text><Text style={[c.figure, { color: "#26352a", fontFamily: "Helvetica-Bold" }]}>{s.paid}</Text></View>}
        </View>
        {s.accounts.length > 0 && (
          <View style={c.section}>
            <Text style={c.heading}>You may pay at the following accounts:</Text>
            {s.accounts.map((a, i) => (
              <View key={i} style={c.row}><Text style={c.label}>{plain(a.bank)}</Text><Text style={{ width: 160 }}>{plain(a.number)}</Text><Text style={c.grow}>{plain(a.name)}</Text></View>
            ))}
          </View>
        )}
        <View style={[c.section, { paddingTop: 10 }]}>
          {s.warning ? <Text style={[c.small, { color: RED }]}>{plain(s.warning)}</Text> : null}
          {s.notes.map((n, i) => <Text key={i} style={c.small}>{plain(n)}</Text>)}
        </View>
        <Text style={c.tagline}>{s.tagline}</Text>
      </Page>
    </Document>,
  );
}

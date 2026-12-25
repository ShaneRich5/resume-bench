import { Document, Font, Link, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import sans from "./fonts/SourceSans3_400Regular.ttf?url";
import sansBold from "./fonts/SourceSans3_600SemiBold.ttf?url";
import serif from "./fonts/SourceSerif4_400Regular.ttf?url";
import serifBold from "./fonts/SourceSerif4_600SemiBold.ttf?url";
import type { Resolved } from "./model";

Font.register({ family: "sans", fonts: [{ src: sans, fontWeight: 400 }, { src: sansBold, fontWeight: 600 }] });
Font.register({ family: "serif", fonts: [{ src: serif, fontWeight: 400 }, { src: serifBold, fontWeight: 600 }] });
// Keep words whole: applicant tracking software reads a hyphenated word as two.
Font.registerHyphenationCallback((word) => [word]);

export const linkFor = (s: string): string | null => {
  const t = s.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t)) return `mailto:${t}`;
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) && !/^\d+(\.\d+)*$/.test(t)) return `https://${t}`;
  return null;
};

const ink = "#111111";
const grey = "#444444";

function styles(size: number) {
  return StyleSheet.create({
    page: { paddingVertical: 43, paddingHorizontal: 47, fontSize: size, lineHeight: 1.35, color: ink },
    name: { fontSize: size * 2.1, fontWeight: 600, lineHeight: 1.15 },
    headline: { fontSize: size * 1.15, marginTop: 2 },
    contact: { flexDirection: "row", flexWrap: "wrap", marginTop: 3, color: grey },
    summary: { marginTop: size * 0.8 },
    section: { marginTop: size * 1.1 },
    title: { fontSize: size * 1.15, fontWeight: 600, paddingBottom: 1.5, marginBottom: size * 0.45, borderBottomWidth: 0.7, borderBottomColor: "#888888" },
    entry: { marginBottom: size * 0.65 },
    row: { flexDirection: "row", justifyContent: "space-between" },
    strong: { fontWeight: 600 },
    side: { color: grey, textAlign: "right", marginLeft: 14, flexShrink: 0 },
    bullet: { flexDirection: "row", marginTop: 1.5 },
    dot: { width: size * 1.05 },
    grow: { flex: 1 },
  });
}

function ResumeDocument({ doc }: { doc: Resolved }) {
  const s = styles(doc.look.size);
  return (
    <Document title={[doc.name, "Resume"].filter(Boolean).join(" - ")} author={doc.name || undefined}>
      <Page size={doc.look.paper} style={[s.page, { fontFamily: doc.look.font }]}>
        {doc.name ? <Text style={s.name}>{doc.name}</Text> : null}
        {doc.headline ? <Text style={s.headline}>{doc.headline}</Text> : null}
        {doc.contact.length ? (
          <Text style={s.contact}>
            {doc.contact.map((c, i) => {
              const href = linkFor(c);
              return (
                <Text key={i}>
                  {i ? "  |  " : ""}
                  {href ? <Link src={href} style={{ color: grey, textDecoration: "none" }}>{c}</Link> : c}
                </Text>
              );
            })}
          </Text>
        ) : null}
        {doc.summary ? <Text style={s.summary}>{doc.summary}</Text> : null}
        {doc.sections.map((sec, i) => (
          <View key={i} style={s.section}>
            <Text style={s.title} minPresenceAhead={40}>{sec.title}</Text>
            {sec.entries.map((e, j) => (
              <View key={j} style={s.entry}>
                <View style={s.row} wrap={false} minPresenceAhead={22}>
                  <Text style={s.grow}>
                    <Text style={s.strong}>{e.title}</Text>
                    {e.org ? `${e.title ? ", " : ""}${e.org}` : ""}
                    {e.place ? `, ${e.place}` : ""}
                  </Text>
                  {e.dates ? <Text style={s.side}>{e.dates}</Text> : null}
                </View>
                {e.bullets.map((b, k) => (
                  <View key={k} style={s.bullet} wrap={false}>
                    <Text style={s.dot}>•</Text>
                    <Text style={s.grow}>{b}</Text>
                  </View>
                ))}
              </View>
            ))}
            {sec.lines.map((l, j) => (
              <Text key={j} style={{ marginBottom: 1.5 }}>
                {l.label ? <Text style={s.strong}>{l.label.replace(/:\s*$/, "")}{l.text ? ": " : ""}</Text> : null}
                {l.text}
              </Text>
            ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}

export type Made = { blob: Blob; pages: number };

export async function makePdf(doc: Resolved): Promise<Made> {
  const blob = await pdf(<ResumeDocument doc={doc} />).toBlob();
  const raw = new TextDecoder("latin1").decode(await blob.arrayBuffer());
  return { blob, pages: (raw.match(/\/Type \/Page\b(?!s)/g) ?? []).length || 1 };
}

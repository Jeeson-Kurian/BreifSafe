/** The explanation, rehydrated on the phone, with every date's origin marked. */
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { daysUntil } from '../../../../src/core/deadlines.ts';
import { languageLabel, OUTPUT_LANGUAGES } from '../../../../src/core/explanation.ts';
import { sendBlocker, type ExplanationState } from '../../engine/session';
import { Badge, Button, Card, Chip, Muted, Notice } from '../components/basics';
import { daysLabel, formatDate, GROUNDING_BADGE, URGENCY_BADGE } from '../labels';
import { useSession } from '../session-context';
import { colors, font, space } from '../theme';

export function ExplainScreen(props: { language: string; onLanguage: (code: string) => void }) {
  const { session, snapshot } = useSession();
  const state: ExplanationState | undefined = snapshot.explanations[props.language];
  const requested = OUTPUT_LANGUAGES.filter((l) => snapshot.explanations[l.code] !== undefined);
  const blocker = sendBlocker(snapshot);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {requested.length > 1 ? (
        <View style={styles.chips}>
          {requested.map((l) => (
            <Chip key={l.code} label={l.label} selected={l.code === props.language} onPress={() => props.onLanguage(l.code)} />
          ))}
        </View>
      ) : null}

      {!state ? (
        <Card title={`Explain in ${languageLabel(props.language)}`}>
          <Muted>Nothing has been sent yet for this language.</Muted>
          <Button label="Explain the letter" onPress={() => void session.explain(props.language)} disabled={blocker !== null} />
          {blocker ? <Muted>{blocker}</Muted> : null}
        </Card>
      ) : null}

      {state?.status === 'loading' ? (
        <Card>
          <View style={styles.row}>
            <ActivityIndicator color={colors.brand} />
            <Text style={styles.body}>Explaining the redacted letter…</Text>
          </View>
          <Muted>Only the redacted text was sent. Names and numbers are put back on this phone.</Muted>
        </Card>
      ) : null}

      {state?.status === 'failed' ? (
        <Card>
          <Notice tone="danger" text={state.message} />
          <Button label="Try again" onPress={() => void session.explain(props.language)} disabled={blocker !== null} />
        </Card>
      ) : null}

      {state?.status === 'done' ? <Explanation state={state} /> : null}
    </ScrollView>
  );
}

function Explanation({ state }: { state: Extract<ExplanationState, { status: 'done' }> }) {
  const e = state.explanation;
  return (
    <>
      <Card title={e.documentType || 'Letter'}>
        <View style={styles.row}>
          <Badge {...URGENCY_BADGE[e.urgency]} />
          {e.sender ? <Text style={styles.meta}>{e.sender}</Text> : null}
        </View>
        <Text style={styles.summary}>{e.summary}</Text>
      </Card>

      {state.deadlines.length > 0 ? (
        <Card title="Dates">
          {state.deadlines.map((d, i) => (
            <View key={`${d.date}-${i}`} style={styles.block}>
              <Text style={styles.date}>
                {formatDate(d.date)} · {daysLabel(daysUntil(d.date))}
              </Text>
              <Badge {...GROUNDING_BADGE[d.grounding]} />
              <Text style={styles.body}>{d.description}</Text>
              {d.consequence ? <Muted>If missed: {d.consequence}</Muted> : null}
            </View>
          ))}
        </Card>
      ) : null}

      {e.actions.length > 0 ? (
        <Card title="What to do">
          {e.actions.map((a, i) => (
            <View key={i} style={styles.block}>
              <Text style={styles.strong}>
                {i + 1}. {a.title}
              </Text>
              {a.detail ? <Text style={styles.body}>{a.detail}</Text> : null}
              {a.dueDate ? <Muted>By {formatDate(a.dueDate)}</Muted> : null}
            </View>
          ))}
        </Card>
      ) : null}

      {e.amounts.length > 0 ? (
        <Card title="Amounts">
          {e.amounts.map((a, i) => (
            <Text key={i} style={styles.body}>
              <Text style={styles.strong}>{a.amount}</Text> {a.purpose}
            </Text>
          ))}
        </Card>
      ) : null}

      {e.glossary.length > 0 ? (
        <Card title="Words in the letter">
          {e.glossary.map((g, i) => (
            <Text key={i} style={styles.body}>
              <Text style={styles.strong}>{g.term}</Text>: {g.explanation}
            </Text>
          ))}
        </Card>
      ) : null}

      {e.caveats.length > 0 ? (
        <Card title="Please check">
          {e.caveats.map((c, i) => (
            <Text key={i} style={styles.body}>
              • {c}
            </Text>
          ))}
        </Card>
      ) : null}

      <Muted>General information, not legal advice. Dates marked “check it” were not found in the letter. {state.note}</Muted>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap' },
  body: { fontSize: font.body, color: colors.text, lineHeight: 22 },
  strong: { fontSize: font.body, color: colors.text, fontWeight: '700' },
  meta: { fontSize: font.small, color: colors.muted },
  summary: { fontSize: font.large, color: colors.text, lineHeight: 25 },
  block: { gap: space.xs, paddingVertical: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  date: { fontSize: font.large, fontWeight: '700', color: colors.text },
});

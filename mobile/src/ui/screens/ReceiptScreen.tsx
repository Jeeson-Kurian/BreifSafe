/** The privacy ledger for this session, and the way to end it. */
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { buildReceipt } from '../../engine/receipt';
import { Badge, Button, Card, Muted, Notice } from '../components/basics';
import { ROUTE_BADGE } from '../labels';
import { useSession } from '../session-context';
import { colors, font, radius, space } from '../theme';

export function ReceiptScreen() {
  const { session, snapshot, whileExternal } = useSession();
  const cloudSteps = snapshot.ledger.filter((e) => e.route === 'cloud').length;

  async function share() {
    try {
      await whileExternal(() => Share.share({ title: 'BriefSafe privacy receipt', message: buildReceipt(snapshot.ledger) }));
    } catch (error) {
      Alert.alert('Could not share', error instanceof Error ? error.message : String(error));
    }
  }

  function end() {
    Alert.alert('End this session?', 'The letter, the explanation and this receipt are deleted from the phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End session', style: 'destructive', onPress: () => session.wipe() },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Notice
        tone={cloudSteps === 0 ? 'ok' : 'neutral'}
        text={
          cloudSteps === 0
            ? 'Nothing has left this phone in this session.'
            : `${snapshot.charsSent} characters sent to the cloud (redacted letter plus instructions) in ${cloudSteps} request(s). The photo, the original letter and the list of removed data stayed on this phone.`
        }
      />

      <Card title="Every step">
        {snapshot.ledger.map((e) => (
          <View key={e.id} style={styles.entry}>
            <View style={styles.row}>
              <Text style={styles.step}>
                {e.id}. {e.step}
              </Text>
              <Badge {...ROUTE_BADGE[e.route]} />
            </View>
            {e.model ? <Muted>{e.model}</Muted> : null}
            {e.note ? <Muted>{e.note}</Muted> : null}
            {e.route === 'cloud' ? (
              <>
                <Muted>{e.charsSentOffDevice} characters · SHA-256</Muted>
                <Text selectable style={styles.hash}>
                  {e.payloadSha256 ?? 'n/a'}
                </Text>
              </>
            ) : null}
          </View>
        ))}
      </Card>

      <Button label="Share privacy receipt" variant="secondary" onPress={() => void share()} disabled={snapshot.ledger.length === 0} />
      <Muted>The receipt lists steps and fingerprints only. It contains no part of the letter.</Muted>
      <Button label="End session" variant="danger" onPress={end} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xl * 2 },
  entry: { gap: 2, paddingVertical: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  step: { fontSize: font.body, fontWeight: '600', color: colors.text, flexShrink: 1 },
  hash: { fontFamily: font.mono, fontSize: 11, color: colors.text, backgroundColor: colors.background, padding: space.xs, borderRadius: radius.sm },
});

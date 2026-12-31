// The newest books on Home on a wide window: four across, lit, the newest largest. Their covers
// stand on one line, with each one's story underneath.
import { StyleSheet, View } from 'react-native';

import { COVER_ASPECT } from '@/features/books/book-cover';

import { FeedCard } from './feed-card';
import type { FeedItem } from './queries';

export const GALLERY_SIZE = 4;
const GAP = 40;
// Each cover's share of its column.
const SHARES = [1, 0.66, 0.78, 0.66];
const LIGHTS = [1, 0.7, 0.75, 0.7];

export function FeedGallery({
  items,
  viewerId,
  width,
}: {
  items: FeedItem[];
  viewerId: string | null;
  width: number;
}) {
  const column = Math.floor((width - GAP * (GALLERY_SIZE - 1)) / GALLERY_SIZE);
  if (column <= 0) return null;
  const shelf = Math.round(column * COVER_ASPECT);
  return (
    <View style={styles.row}>
      {items.map((item, i) => (
        <View key={item.id} style={{ width: column }}>
          <FeedCard
            item={item}
            viewerId={viewerId}
            hung={{
              width: Math.round(column * (SHARES[i] ?? 0.66)),
              shelf,
              light: LIGHTS[i] ?? 0.7,
            }}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: GAP } });

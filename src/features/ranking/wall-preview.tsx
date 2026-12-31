// The six best books as a small wall, for the top of a profile: the best in the middle, the next
// two beside it, then three small ones.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import type { RankedBook } from './queries';
import { WallBook } from './ranked-wall';

const MAX_WIDTH = 380;
const MIN_COVER = 44; // still easy to tap
// Shares of the width, best book first. The widest of each column, plus the gaps, fit in 1.
const SHARES = [0.44, 0.31, 0.27, 0.18, 0.165, 0.15];
const COLUMNS = [[1, 2], [0], [3, 4, 5]];

export function WallPreview({ books }: { books: readonly RankedBook[] }) {
  const [width, setWidth] = useState(0);
  const wall = Math.min(width, MAX_WIDTH);
  if (books.length === 0) return null;
  return (
    <View style={styles.wall} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {wall > 0
        ? COLUMNS.map((column) => column.filter((i) => i < books.length))
            .filter((column) => column.length > 0)
            .map((column) => (
              <View key={column[0]} style={styles.column}>
                {column.map((i) => (
                  <WallBook
                    key={books[i]!.workId}
                    book={books[i]!}
                    width={Math.max(MIN_COVER, Math.floor(wall * SHARES[i]!))}
                    caption={false}
                  />
                ))}
              </View>
            ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.md },
  column: { alignItems: 'center', gap: space.md },
});

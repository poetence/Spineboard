import type { BookCover as Cover } from '@shared/books/types';
import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { fontFamily, useColors, useCoverLook } from '@/theme';

import { COVER_INK, clothColor, type CoverSize, coverUri } from './covers';

type Props = {
  title: string;
  author?: string | null;
  cover: Cover;
  width: number;
  // No shadow, for a cover inside a frame.
  flat?: boolean;
  // For one large cover: its own shape, fitted into the usual box (which keeps its size, so nothing
  // moves when the image arrives). Otherwise covers are cropped to line up.
  natural?: boolean;
};

export const COVER_ASPECT = 1.5; // height / width of a typical trade book

// A book cover hung on the wall: square corners, a thin edge and a shadow. Falls back to a typographic
// cover when there's no image or it fails to load, so grids never show a grey box.
export function BookCover({ title, author, cover, width, flat = false, natural = false }: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const look = useCoverLook();
  // Open Library's S is ~40px wide and M ~180px: pick for 2–3× pixel density.
  const size: CoverSize = width > 90 ? 'L' : 'M';
  const uri = coverUri(cover, size);
  // Height over width of the image that loaded, for that image only.
  const [shape, setShape] = useState<{ uri: string; ratio: number } | null>(null);
  const ratio = natural && shape && shape.uri === uri ? shape.ratio : COVER_ASPECT;
  const boxHeight = Math.round(width * COVER_ASPECT);
  const height = Math.min(boxHeight, Math.round(width * ratio));
  const label = author
    ? t('books.coverAlt', { title, author })
    : t('books.coverAltNoAuthor', { title });

  const framed = (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[
        styles.frame,
        {
          width: ratio > COVER_ASPECT ? Math.round(boxHeight / ratio) : width,
          height,
          backgroundColor: colors.surface,
          boxShadow: flat ? undefined : width > 90 ? look.large : look.small,
        },
      ]}
    >
      {uri ? (
        <CoverImage
          key={uri}
          uri={uri}
          title={title}
          author={author}
          width={width}
          onShape={natural ? (r) => setShape({ uri, ratio: r }) : undefined}
        />
      ) : (
        <TypographicCover title={title} author={author} width={width} />
      )}
      <View style={[StyleSheet.absoluteFill, styles.edge, { borderColor: look.edge }]} />
    </View>
  );
  return natural ? (
    <View style={[styles.box, { width, height: boxHeight }]}>{framed}</View>
  ) : (
    framed
  );
}

function CoverImage({
  uri,
  title,
  author,
  width,
  onShape,
}: {
  uri: string;
  title: string;
  author?: string | null;
  width: number;
  onShape?: (ratio: number) => void;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <TypographicCover title={title} author={author} width={width} />;
  return (
    <Image
      source={{ uri }}
      style={StyleSheet.absoluteFill}
      testID="cover-image"
      contentFit="cover"
      transition={120}
      cachePolicy="disk"
      recyclingKey={uri}
      onLoad={({ source }) => {
        if (source.width > 0 && source.height > 0) onShape?.(source.height / source.width);
      }}
      onError={() => setFailed(true)}
      accessible={false}
    />
  );
}

function TypographicCover({
  title,
  author,
  width,
}: {
  title: string;
  author?: string | null;
  width: number;
}) {
  const titleSize = Math.max(9, Math.min(26, width * 0.13));
  const small = width < 60;
  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.typographic,
        { backgroundColor: clothColor(title), padding: Math.max(4, width * 0.09) },
      ]}
    >
      <View style={[styles.rule, { marginBottom: width * 0.06 }]} />
      {/* Cover art scales with the cover, not the OS text size; the label carries the text. */}
      <Text
        allowFontScaling={false}
        numberOfLines={small ? 3 : 5}
        style={[
          styles.title,
          { fontSize: titleSize, lineHeight: Math.round(titleSize * 1.15), color: COVER_INK },
        ]}
      >
        {title}
      </Text>
      {author && !small ? (
        <Text
          allowFontScaling={false}
          numberOfLines={2}
          style={[styles.author, { fontSize: Math.max(8, titleSize * 0.5), color: COVER_INK }]}
        >
          {author}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
  },
  box: { alignItems: 'center', justifyContent: 'center' },
  edge: { borderWidth: 1, pointerEvents: 'none' },
  typographic: { justifyContent: 'flex-start' },
  rule: { height: 1, backgroundColor: COVER_INK, opacity: 0.5, width: '40%' },
  title: { fontFamily: fontFamily.display, textAlign: 'auto' },
  author: {
    fontFamily: fontFamily.bodyMedium,
    marginTop: 'auto',
    opacity: 0.85,
    textAlign: 'auto',
  },
});

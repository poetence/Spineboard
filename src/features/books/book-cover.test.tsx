import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import '@/i18n';

import { BookCover } from './book-cover';

const cover = { kind: 'openlibrary', id: '1' } as const;
const size = () => {
  const { width, height } = StyleSheet.flatten(screen.getByLabelText('Cover of Circe').props.style);
  return { width, height };
};
const load = (width: number, height: number) =>
  fireEvent(screen.getByTestId('cover-image'), 'load', {
    nativeEvent: { source: { width, height } },
  });

it('crops to the usual shape by default', async () => {
  await render(<BookCover title="Circe" cover={cover} width={100} />);
  await load(100, 100);
  expect(size()).toEqual({ width: 100, height: 150 });
});

it('fits a natural cover inside the same box, whatever its shape', async () => {
  await render(<BookCover title="Circe" cover={cover} width={100} natural />);
  expect(size()).toEqual({ width: 100, height: 150 });
  await load(200, 200);
  expect(size()).toEqual({ width: 100, height: 100 });
  await load(100, 200);
  expect(size()).toEqual({ width: 75, height: 150 });
});

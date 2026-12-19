import test from 'node:test';
import assert from 'node:assert/strict';
import { isRealPropertyPhoto, resolveSmartPropertyMedia } from './mediaGallery';

test('isRealPropertyPhoto rejects generic map thumbnails and empty strings', () => {
  assert.equal(isRealPropertyPhoto(''), false);
  assert.equal(isRealPropertyPhoto('https://tile.openstreetmap.org/0/0/0.png'), false);
  assert.equal(isRealPropertyPhoto('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/0/0/0'), false);
  assert.equal(isRealPropertyPhoto('https://cdn.example.com/no-photo-placeholder.png'), false);
  assert.equal(isRealPropertyPhoto('/src/assets/images/prop_craftsman_ext_1794630630705.jpg'), true);
});

test('resolveSmartPropertyMedia selects best Zillow/Redfin gallery or front-exterior image', () => {
  const zillow = [
    'https://tile.openstreetmap.org/0/0/0.png',
    '/src/assets/images/prop_craftsman_ext_1794630630705.jpg',
    '/src/assets/images/prop_kitchen_int_1794630631904.jpg',
  ];
  const redfin = [
    '/src/assets/images/prop_colonial_ext_1794630631551.jpg',
    '/src/assets/images/prop_kitchen_int_1794630631904.jpg',
    '/src/assets/images/prop_living_int_1794630632820.jpg',
    '/src/assets/images/prop_craftsman_ext_1794630630705.jpg',
  ];

  const result = resolveSmartPropertyMedia(zillow, redfin);
  assert.equal(result.mode, 'photos');
  assert.equal(result.selectedSource, 'redfin');
  assert.equal(result.photos.length, 4);
});

test('resolveSmartPropertyMedia keeps single Zillow/Redfin front-exterior photo and falls back to satellite when zero photos exist', () => {
  const singleFront = resolveSmartPropertyMedia(['/front-exterior.jpg'], []);
  assert.equal(singleFront.mode, 'photos');
  assert.equal(singleFront.selectedSource, 'zillow');
  assert.equal(singleFront.photos.length, 1);

  const zeroPhotos = resolveSmartPropertyMedia(['https://tile.openstreetmap.org/0/0/0.png'], []);
  assert.equal(zeroPhotos.mode, 'satellite_fallback');
  assert.equal(zeroPhotos.selectedSource, 'satellite');
  assert.equal(zeroPhotos.photos.length, 0);
});

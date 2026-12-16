import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path('tools').resolve()))
import validation
import media


class ReviewTests(unittest.TestCase):
    def test_mapping(self):
        mapping = {f'v-{lang}-{n}': [provider, None]
                   for lang in ('hk', 'cn', 'it', 'th')
                   for n, provider in zip('257', ('CosyVoice3', 'OpenArt', 'ElevenLabs'))}
        self.assertEqual(validation.provider_map(json.dumps(mapping)), mapping)
        for lang in ('hk', 'cn', 'it', 'th'):
            for bad in ('ElevenLabs', 'other'):
                invalid = mapping | {f'v-{lang}-2': [bad, None]}
                with self.assertRaises(ValueError):
                    validation.provider_map(json.dumps(invalid))
        with self.assertRaises(ValueError):
            validation.provider_map('{"x":1,"x":2}')

    def test_ceiling(self):
        media.check_limit(90, 10, 100)
        with self.assertRaises(SystemExit):
            media.check_limit(90, 11, 100)

    @patch('validation.subprocess.check_output')
    def test_codecs(self, probe):
        for v, a in [('h264', 'opus'), ('hevc', 'aac')]:
            probe.return_value = json.dumps(dict(format=dict(format_name='mp4'), streams=[
                dict(codec_type='video', codec_name=v, pix_fmt='yuv420p'),
                dict(codec_type='audio', codec_name=a)]))
            with self.assertRaises(ValueError):
                validation.duration('fixture')

    def test_reference(self):
        with patch('validation.duration', side_effect=[60, 56]):
            with self.assertRaisesRegex(ValueError, 'Duration'):
                validation.validate('dub', 'ref', 60)
        with patch('validation.duration', return_value=60), patch(
                'validation.frame', side_effect=[bytes(100), bytes([255])*100]):
            with self.assertRaisesRegex(ValueError, 'Visual'):
                validation.validate('dub', 'ref', 60)


if __name__ == '__main__':
    unittest.main()

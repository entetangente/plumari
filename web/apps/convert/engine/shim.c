/*
 * plumari: a thin door to FFmpeg's demuxers and decoders, for files the browser engine cannot open.
 * It only reads. Writing is done by the browser's own encoders, so no encoder is built in.
 *
 * SPDX-License-Identifier: LGPL-2.1-or-later
 */
#include <emscripten.h>
#include <libavcodec/avcodec.h>
#include <libavformat/avformat.h>
#include <libavutil/display.h>
#include <libavutil/imgutils.h>
#include <libavutil/opt.h>
#include <libswresample/swresample.h>
#include <libswscale/swscale.h>

#define KEEP EMSCRIPTEN_KEEPALIVE
#define IO_SIZE (256 * 1024)

/* The file stays where it is; the worker reads the parts that are asked for. */
EM_JS(int, js_read, (double pos, uint8_t *buf, int n), { return Module.readAt(pos, buf, n); });

static AVFormatContext *fmt;
static AVIOContext *io;
static AVCodecContext *vdec, *adec;
static int vi = -1, ai = -1, eof, vdone, adone, want_v, want_a;
static double fpos, fsize, t0;
static AVPacket *pkt;
static AVFrame *frame;
static struct SwsContext *sws;
static SwrContext *swr;
static uint8_t *out;
static unsigned out_cap;
static double out_time, out_dur;
static int out_n, out_w, out_h, out_rate, out_ch, in_fmt = -1, in_rate, in_ch;

static int io_read(void *o, uint8_t *buf, int n) {
  if (fpos >= fsize) return AVERROR_EOF;
  int r = js_read(fpos, buf, n);
  if (r <= 0) return AVERROR_EOF;
  fpos += r;
  return r;
}
static int64_t io_seek(void *o, int64_t off, int whence) {
  if (whence == AVSEEK_SIZE) return (int64_t)fsize;
  double p = whence == SEEK_CUR ? fpos + off : whence == SEEK_END ? fsize + off : off;
  if (p < 0) return AVERROR(EINVAL);
  return (int64_t)(fpos = p);
}

static AVCodecContext *decoder(AVStream *s) {
  const AVCodec *c = avcodec_find_decoder(s->codecpar->codec_id);
  if (!c) return NULL;
  AVCodecContext *x = avcodec_alloc_context3(c);
  if (!x) return NULL;
  x->pkt_timebase = s->time_base;
  if (avcodec_parameters_to_context(x, s->codecpar) < 0 || avcodec_open2(x, c, NULL) < 0) avcodec_free_context(&x);
  return x;
}

KEEP void oo_close(void) {
  avcodec_free_context(&vdec);
  avcodec_free_context(&adec);
  if (fmt) avformat_close_input(&fmt);
  if (io) { av_freep(&io->buffer); avio_context_free(&io); }
  sws_freeContext(sws); sws = NULL;
  swr_free(&swr);
  av_packet_free(&pkt);
  av_frame_free(&frame);
  vi = ai = -1;
  in_fmt = -1; in_rate = in_ch = out_rate = out_ch = out_w = out_h = 0;
  eof = vdone = adone = 0;
}

/* 0 when there is something to read, otherwise FFmpeg's error number. */
KEEP int oo_open(double size, const char *name) {
  oo_close();
  av_log_set_level(AV_LOG_QUIET);
  fpos = 0; fsize = size;
  uint8_t *b = av_malloc(IO_SIZE);
  io = avio_alloc_context(b, IO_SIZE, 0, NULL, io_read, NULL, io_seek);
  fmt = avformat_alloc_context();
  pkt = av_packet_alloc();
  frame = av_frame_alloc();
  if (!b || !io || !fmt || !pkt || !frame) return AVERROR(ENOMEM);
  fmt->pb = io;
  int r = avformat_open_input(&fmt, name, NULL, NULL);
  if (r < 0) return r;
  if ((r = avformat_find_stream_info(fmt, NULL)) < 0) return r;
  vi = av_find_best_stream(fmt, AVMEDIA_TYPE_VIDEO, -1, -1, NULL, 0);
  if (vi >= 0 && (fmt->streams[vi]->disposition & AV_DISPOSITION_ATTACHED_PIC)) vi = -1;
  ai = av_find_best_stream(fmt, AVMEDIA_TYPE_AUDIO, -1, -1, NULL, 0);
  if (vi < 0 && ai < 0) return AVERROR_STREAM_NOT_FOUND;
  if (vi >= 0) vdec = decoder(fmt->streams[vi]);
  if (ai >= 0) adec = decoder(fmt->streams[ai]);
  t0 = fmt->start_time == AV_NOPTS_VALUE ? 0 : fmt->start_time / (double)AV_TIME_BASE;
  return 0;
}
KEEP double oo_duration(void) { return fmt && fmt->duration != AV_NOPTS_VALUE ? fmt->duration / (double)AV_TIME_BASE : 0; }
KEEP const char *oo_format(void) { return fmt ? fmt->iformat->name : ""; }
KEEP const char *oo_codec(int video) {
  int i = video ? vi : ai;
  return i < 0 ? "" : avcodec_get_name(fmt->streams[i]->codecpar->codec_id);
}
KEEP int oo_can(int video) { return video ? !!vdec : !!adec; }
KEEP int oo_channels(void) { return ai < 0 ? 0 : fmt->streams[ai]->codecpar->ch_layout.nb_channels; }
KEEP int oo_samplerate(void) { return ai < 0 ? 0 : fmt->streams[ai]->codecpar->sample_rate; }
/* Shown size: pixels need not be square in old recordings. */
KEEP int oo_height(void) { return vi < 0 ? 0 : fmt->streams[vi]->codecpar->height; }
KEEP int oo_width(void) {
  if (vi < 0) return 0;
  AVRational a = av_guess_sample_aspect_ratio(fmt, fmt->streams[vi], NULL);
  int w = fmt->streams[vi]->codecpar->width;
  return a.num > 0 && a.den > 0 ? (int)av_rescale(w, a.num, a.den) : w;
}
KEEP double oo_fps(void) {
  if (vi < 0) return 0;
  AVRational r = av_guess_frame_rate(fmt, fmt->streams[vi], NULL);
  return r.num > 0 && r.den > 0 ? av_q2d(r) : 0;
}
KEEP int oo_rotation(void) {
  if (vi < 0) return 0;
  const AVPacketSideData *d = av_packet_side_data_get(fmt->streams[vi]->codecpar->coded_side_data, fmt->streams[vi]->codecpar->nb_coded_side_data, AV_PKT_DATA_DISPLAYMATRIX);
  if (!d) return 0;
  double a = -av_display_rotation_get((const int32_t *)d->data);
  return a != a ? 0 : (((int)(a + (a < 0 ? -0.5 : 0.5)) % 360) + 360) % 360;
}

/* Which parts are wanted, how large the pictures should come out, and the sample rate (0: as it is). */
KEEP void oo_want(int video, int audio, int w, int h, int rate) {
  want_v = video && vdec; want_a = audio && adec;
  vdone = !want_v; adone = !want_a;
  out_w = w; out_h = h;
  out_rate = rate;
  for (unsigned i = 0; i < fmt->nb_streams; i++)
    fmt->streams[i]->discard = ((int)i == vi && want_v) || ((int)i == ai && want_a) ? AVDISCARD_DEFAULT : AVDISCARD_ALL;
}

static double when(AVStream *s) {
  int64_t p = frame->best_effort_timestamp;
  return p == AV_NOPTS_VALUE ? -1 : p * av_q2d(s->time_base) - t0;
}
static int room(int n) {
  av_fast_malloc(&out, &out_cap, n);
  return out ? 0 : AVERROR(ENOMEM);
}

static int picture(enum AVPixelFormat to, int w, int h) {
  int n = av_image_get_buffer_size(to, w, h, 1);
  if (n < 0 || room(n) < 0) return AVERROR(ENOMEM);
  uint8_t *d[4]; int l[4];
  av_image_fill_arrays(d, l, out, to, w, h, 1);
  if (frame->format == to && frame->width == w && frame->height == h) {
    av_image_copy(d, l, (const uint8_t **)frame->data, frame->linesize, to, w, h);
  } else {
    sws = sws_getCachedContext(sws, frame->width, frame->height, frame->format, w, h, to, SWS_BICUBIC | SWS_ACCURATE_RND | SWS_FULL_CHR_H_INP, NULL, NULL, NULL);
    if (!sws) return AVERROR(EINVAL);
    if (to == AV_PIX_FMT_YUV420P) {
      /* Limited range on the way out, whatever came in. */
      const int *c = sws_getCoefficients(frame->colorspace == AVCOL_SPC_BT709 ? SWS_CS_ITU709 : SWS_CS_ITU601);
      sws_setColorspaceDetails(sws, c, frame->color_range == AVCOL_RANGE_JPEG, c, 0, 0, 1 << 16, 1 << 16);
    }
    sws_scale(sws, (const uint8_t *const *)frame->data, frame->linesize, 0, frame->height, d, l);
  }
  out_n = n;
  return 0;
}

static int sound(void) {
  int ch = frame->ch_layout.nb_channels;
  if (!swr || in_fmt != frame->format || in_rate != frame->sample_rate || in_ch != ch) {
    /* The output keeps the first rate, a file may change in between. */
    if (!out_rate) out_rate = frame->sample_rate;
    if (!out_ch) out_ch = ch > 1 ? 2 : 1;
    AVChannelLayout o, i;
    av_channel_layout_default(&o, out_ch);
    if (frame->ch_layout.order == AV_CHANNEL_ORDER_UNSPEC) av_channel_layout_default(&i, ch); else av_channel_layout_copy(&i, &frame->ch_layout);
    swr_free(&swr);
    int r = swr_alloc_set_opts2(&swr, &o, AV_SAMPLE_FMT_FLT, out_rate, &i, frame->format, frame->sample_rate, 0, NULL);
    av_channel_layout_uninit(&i);
    if (r < 0 || (r = swr_init(swr)) < 0) return r;
    in_fmt = frame->format; in_rate = frame->sample_rate; in_ch = ch;
  }
  int max = swr_get_out_samples(swr, frame->nb_samples);
  if (room(max * out_ch * 4 + 16) < 0) return AVERROR(ENOMEM);
  int n = swr_convert(swr, &out, max, (const uint8_t **)frame->extended_data, frame->nb_samples);
  if (n < 0) return n;
  out_n = n;
  return 0;
}

/* 1: a picture is ready, 2: sound is ready, 0: the end. A damaged spot is skipped, as a player would. */
KEEP int oo_next(void) {
  for (;;) {
    if (!vdone) {
      int r = avcodec_receive_frame(vdec, frame);
      if (!r) {
        out_time = when(fmt->streams[vi]);
        out_dur = frame->duration * av_q2d(fmt->streams[vi]->time_base);
        r = picture(AV_PIX_FMT_YUV420P, out_w, out_h);
        av_frame_unref(frame);
        if (r < 0) return r;
        return 1;
      }
      if (r != AVERROR(EAGAIN)) vdone = 1;
    }
    if (!adone) {
      int r = avcodec_receive_frame(adec, frame);
      if (!r) {
        out_time = when(fmt->streams[ai]);
        r = sound();
        av_frame_unref(frame);
        if (r < 0) return r;
        if (!out_n) continue;
        return 2;
      }
      if (r != AVERROR(EAGAIN)) adone = 1;
    }
    if (vdone && adone) return 0;
    if (eof) return 0;
    int r = av_read_frame(fmt, pkt);
    if (r < 0) {
      eof = 1;
      if (!vdone) avcodec_send_packet(vdec, NULL);
      if (!adone) avcodec_send_packet(adec, NULL);
      /* Both are emptied by the rounds that follow. */
      eof = 0;
      if (vdone && adone) return 0;
      continue;
    }
    if (pkt->stream_index == vi && !vdone) avcodec_send_packet(vdec, pkt);
    else if (pkt->stream_index == ai && !adone) avcodec_send_packet(adec, pkt);
    av_packet_unref(pkt);
  }
}
KEEP uint8_t *oo_data(void) { return out; }
KEEP int oo_count(void) { return out_n; }
KEEP double oo_time(void) { return out_time; }
KEEP double oo_frame_duration(void) { return out_dur; }
KEEP int oo_rate(void) { return out_rate; }
KEEP int oo_ch(void) { return out_ch; }
KEEP int oo_w(void) { return out_w; }
KEEP int oo_h(void) { return out_h; }

/* A single picture (TIFF, PSD, TGA …) as RGBA. The bytes must be followed by AV_INPUT_BUFFER_PADDING_SIZE zeros. */
KEEP int oo_picture(const char *codec, uint8_t *data, int n) {
  oo_close();
  av_log_set_level(AV_LOG_QUIET);
  const AVCodec *c = avcodec_find_decoder_by_name(codec);
  if (!c) return AVERROR_DECODER_NOT_FOUND;
  AVCodecContext *x = avcodec_alloc_context3(c);
  pkt = av_packet_alloc();
  frame = av_frame_alloc();
  int r = avcodec_open2(x, c, NULL);
  if (r >= 0) {
    pkt->data = data;
    pkt->size = n;
    r = avcodec_send_packet(x, pkt);
    if (r >= 0) avcodec_send_packet(x, NULL);
    if (r >= 0) r = avcodec_receive_frame(x, frame);
    if (r >= 0) { out_w = frame->width; out_h = frame->height; r = picture(AV_PIX_FMT_RGBA, out_w, out_h); }
  }
  avcodec_free_context(&x);
  int w = out_w, h = out_h;
  oo_close();
  out_w = w; out_h = h;
  return r < 0 ? r : 0;
}

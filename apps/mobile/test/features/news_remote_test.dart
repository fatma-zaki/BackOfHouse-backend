import 'package:backofhouse/core/network/api_exception.dart';
import 'package:backofhouse/core/utils/paginated.dart';
import 'package:backofhouse/features/news/data/news_data.dart';
import 'package:backofhouse/features/news/domain/article.dart';
import 'package:flutter_test/flutter_test.dart';

import '../helpers/fake_backend.dart';

Map<String, Object?> _article({bool liked = false, bool withBody = true}) => {
  'id': 'a1',
  'topic': 'REGULATORY',
  'category': 'Technical Mandate',
  'title': 'New rigging rules',
  'summary': 'What changes.',
  'source': 'General Entertainment Authority',
  'teaser': 'Compliance guidelines',
  'read_minutes': 4,
  'published_at': '2026-12-01T09:00:00Z',
  'image_url': null,
  'image_caption': null,
  'breaking': true,
  'labels': ['Mandate'],
  'author': {
    'name': 'Sara',
    'role': 'Editor',
    'photo_url': null,
    'verified': true,
  },
  if (withBody) ...{
    'directives': ['Certify riggers'],
    'body': [
      {'type': 'PARAGRAPH', 'text': 'Intro.'},
      {'type': 'QUOTE', 'text': 'Safety first.', 'attribution': 'GEA'},
      {'type': 'NOTICE', 'title': 'Deadline', 'text': '1 March.'},
      {'type': 'VIDEO', 'text': 'Unknown block.'},
    ],
    'keywords': ['rigging'],
  },
  'saved': false,
  'like_count': liked ? 11 : 10,
  'liked': liked,
  'comment_count': 2,
};

const _comment = {
  'id': 'c1',
  'article_id': 'a1',
  'author_name': 'Omar',
  'author_headline': null,
  'author_avatar_url': null,
  'text': 'Useful.',
  'created_at': '2026-12-02T10:00:00Z',
  'mine': true,
};

void main() {
  test(
    'lists with order, topic and query; list items may omit the body',
    () async {
      final backend = FakeBackend(
        (_) => (
          status: 200,
          body: {
            'data': [_article(withBody: false)],
            'meta': {'page': 1, 'page_size': 20, 'has_more': false},
          },
        ),
      );
      final page = await NewsRemoteDataSource(fakeApiClient(backend))
          .getArticles((
            order: NewsOrder.latest,
            topic: NewsTopic.regulatory,
            query: ' gea ',
          ), const PageRequest());

      expect(backend.last.path, '/news');
      expect(backend.last.queryParameters, {
        'page': 1,
        'page_size': 20,
        'order': 'LATEST',
        'topic': 'REGULATORY',
        'q': 'gea',
      });
      final a = page.items.single;
      expect(a.topic, NewsTopic.regulatory);
      expect(a.breaking, isTrue);
      expect(a.author?.verified, isTrue);
      expect(a.body, isEmpty);
      expect(a.directives, isEmpty);
    },
  );

  test('detail maps the body blocks and skips unknown ones', () async {
    final backend = FakeBackend.data(_article());
    final a = await NewsRemoteDataSource(fakeApiClient(backend))
        .getArticle('a1');

    expect(backend.last.path, '/news/a1');
    expect(a.body, hasLength(3));
    expect(a.body[0], isA<ArticleParagraph>());
    expect((a.body[1] as ArticleQuote).attribution, 'GEA');
    expect((a.body[2] as ArticleNotice).title, 'Deadline');
    expect(a.directives, ['Certify riggers']);
  });

  test('related, save, unsave, like and unlike', () async {
    final backend = FakeBackend(
      (o) => o.path.endsWith('/related')
          ? (
              status: 200,
              body: {
                'data': [_article()],
              },
            )
          : (status: 200, body: {'data': _article(liked: o.method == 'PUT')}),
    );
    final source = NewsRemoteDataSource(fakeApiClient(backend));

    expect(await source.getRelated('a1'), hasLength(1));
    expect(backend.last.path, '/news/a1/related');

    await source.setSaved('a1', saved: true);
    expect('${backend.last.method} ${backend.last.path}', 'PUT /news/a1/save');
    await source.setSaved('a1', saved: false);
    expect(backend.last.method, 'DELETE');

    final liked = await source.setLiked('a1', liked: true);
    expect('${backend.last.method} ${backend.last.path}', 'PUT /news/a1/like');
    expect(liked.likeCount, 11);
    await source.setLiked('a1', liked: false);
    expect(backend.last.method, 'DELETE');
  });

  test('comments: page, add trimmed, delete own', () async {
    final backend = FakeBackend(
      (o) => switch (o.method) {
        'GET' => (
          status: 200,
          body: {
            'data': [_comment],
            'meta': {'page': 1, 'page_size': 20, 'has_more': false},
          },
        ),
        'POST' => (status: 201, body: {'data': _comment}),
        _ => (status: 204, body: null),
      },
    );
    final source = NewsRemoteDataSource(fakeApiClient(backend));

    final page = await source.getComments('a1', const PageRequest());
    expect(backend.last.path, '/news/a1/comments');
    expect(page.items.single.mine, isTrue);
    expect(page.items.single.authorHeadline, isNull);

    await source.addComment('a1', '  Useful.  ');
    expect(backend.last.method, 'POST');
    expect(backend.last.data, {'text': 'Useful.'});

    await source.deleteComment('a1', 'c1');
    expect(backend.last.method, 'DELETE');
    expect(backend.last.path, '/news/a1/comments/c1');
  });

  test('a company liking an article is refused by the server', () async {
    final backend = FakeBackend(
      (_) => (status: 403, body: {'code': 'FORBIDDEN', 'message': 'x'}),
    );
    await expectLater(
      NewsRemoteDataSource(fakeApiClient(backend)).setLiked('a1', liked: true),
      throwsA(
        isA<ApiException>().having(
          (e) => e.type,
          'type',
          ApiErrorType.forbidden,
        ),
      ),
    );
  });
}

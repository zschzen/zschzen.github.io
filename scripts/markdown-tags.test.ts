import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import { markdownTags } from './markdown-tags'

const render = (text: string) => MarkdownIt().use(markdownTags).render(text).trim()

assert.equal(render('Sobre #física.'), '<p>Sobre <PostTag name="physics" />.</p>')
for (const plain of ['#nada', 'C#c', 'a/#physics'])
  assert.equal(render(`x ${plain}`), `<p>x ${plain}</p>`)
assert.equal(render('`#c` [#c](/x)'), '<p><code>#c</code> <a href="/x">#c</a></p>')
assert.equal(render('## Em #c'), '<h2>Em #c</h2>')

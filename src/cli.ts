import { parseArgs } from 'node:util';
import { join } from 'node:path';
import { sampleCsv } from './catalog.ts';
import { survey } from './natural.ts';
import { extract, release, save, verify } from './pipeline.ts';

const [task, ...args] = process.argv.slice(2);
const preview = '.cache/preview';
function write(directory: string, files: Record<string, string>) {
  for (const [name, body] of Object.entries(files)) {
    save(directory, name, body);
    console.log(join(directory, name));
  }
}

switch (task) {
  case 'build':
  case 'verify': {
    parseArgs({ args });
    const files = release();
    if (task === 'build') write('dist', files);
    else {
      verify('dist', files);
      console.log('All release files match the reviewed inputs.');
    }
    break;
  }
  case 'extract': {
    const { values } = parseArgs({ args, options: { cache: { type: 'string', default: '.cache' } } });
    write(preview, await extract(values.cache));
    break;
  }
  case 'survey': {
    const { values } = parseArgs({
      args,
      options: { cache: { type: 'string', default: '.cache/natural' }, offline: { type: 'boolean' } },
    });
    write(preview, { 'natural.csv': await survey('data/natural-tiles.txt', values.cache, !!values.offline) });
    break;
  }
  case 'sample': {
    const { values } = parseArgs({
      args,
      options: {
        cache: { type: 'string', default: '.cache/dem' },
        offline: { type: 'boolean' },
        all: { type: 'boolean' },
      },
    });
    write(preview, { 'dem.csv': await sampleCsv('data', values.cache, !!values.all, !!values.offline) });
    break;
  }
  default:
    throw Error('Usage: node src/cli.ts build | verify | extract | survey | sample');
}

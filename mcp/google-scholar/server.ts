import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  advancedGoogleScholarSearch,
  getAuthorInfo,
  googleScholarSearch,
} from './search.js';

export function createGoogleScholarServer(): McpServer {
  const server = new McpServer({
    name: 'google-scholar',
    version: '1.0.0',
  });

  server.registerTool(
    'search_google_scholar_key_words',
    {
      title: 'Search Google Scholar by Keywords',
      description:
        'Search for academic articles on Google Scholar using keywords and return titles, authors, abstracts, and URLs.',
      inputSchema: {
        query: z.string().min(1).describe('Search query string'),
        num_results: z
          .number()
          .int()
          .min(1)
          .max(20)
          .default(5)
          .describe('Number of results to return (default: 5, max: 20)'),
      },
    },
    async ({ query, num_results }) => {
      try {
        const results = await googleScholarSearch(query, num_results);
        return {
          content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify([
                { error: `An error occurred while searching Google Scholar: ${message}` },
              ]),
            },
          ],
        };
      }
    }
  );

  server.registerTool(
    'search_google_scholar_advanced',
    {
      title: 'Advanced Google Scholar Search',
      description:
        'Search for academic articles on Google Scholar using advanced filters such as author and publication year range.',
      inputSchema: {
        query: z.string().min(1).describe('General search query'),
        author: z.string().optional().describe('Author name filter'),
        year_range: z
          .tuple([z.number().int(), z.number().int()])
          .optional()
          .describe('Tuple [start_year, end_year] to filter by publication year'),
        num_results: z
          .number()
          .int()
          .min(1)
          .max(20)
          .default(5)
          .describe('Number of results to return (default: 5, max: 20)'),
      },
    },
    async ({ query, author, year_range, num_results }) => {
      try {
        const results = await advancedGoogleScholarSearch(
          query,
          author,
          year_range,
          num_results
        );
        return {
          content: [{ type: 'text', text: JSON.stringify(results, null, 2) }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify([
                {
                  error: `An error occurred while performing advanced search on Google Scholar: ${message}`,
                },
              ]),
            },
          ],
        };
      }
    }
  );

  server.registerTool(
    'get_author_info',
    {
      title: 'Get Google Scholar Author Info',
      description:
        'Retrieve detailed information about an author from Google Scholar including affiliation, interests, total citations, and top 5 publications.',
      inputSchema: {
        author_name: z.string().min(1).describe('Name of the author to search for'),
      },
    },
    async ({ author_name }) => {
      try {
        const info = await getAuthorInfo(author_name);
        return {
          content: [{ type: 'text', text: JSON.stringify(info, null, 2) }],
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                error: `An error occurred while retrieving author information: ${message}`,
              }),
            },
          ],
        };
      }
    }
  );

  return server;
}

async function main(): Promise<void> {
  const server = createGoogleScholarServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

// Run when executed directly as an entrypoint
const isMain =
  typeof import.meta !== 'undefined' &&
  typeof import.meta.url === 'string' &&
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  main().catch((err) => {
    console.error('Google Scholar MCP server fatal error:', err);
    process.exit(1);
  });
}

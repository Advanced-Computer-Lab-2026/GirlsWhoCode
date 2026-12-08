
import assert from 'node:assert/strict';
import { z } from 'zod';

import { createLLMProvider } from './providerFactory.js';

import {
    defineTool,
    toolSuccess,
    STUDENT_ACTORS,
    emptyInputSchema,
    getToolInputJsonSchema,
} from '../toolContracts.js';

// Simulated academic tools.
// These contain test data only, not real student records.

const scheduleTool = defineTool({
    name: 'get_my_schedule',

    description:
        'Retrieve the current student schedule for a selected day.',

    allowedActors: [...STUDENT_ACTORS],

    kind: 'read',

    inputSchema: z.strictObject({
        day: z.enum([
            'Sunday',
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
        ]),
    }),

    execute: async ({ day }) => {
        return toolSuccess({
            day,
            courses: day === 'Monday'
                ? [
                    {
                        courseCode: 'CSEN501',
                        type: 'Lecture',
                        slot: 2,
                    },
                    {
                        courseCode: 'CSEN502',
                        type: 'Tutorial',
                        slot: 4,
                    },
                ]
                : [],
        });
    },
});

const registeredCoursesTool = defineTool({
    name: 'get_my_registered_courses',

    description:
        'Retrieve all courses registered by the current student.',

    allowedActors: [...STUDENT_ACTORS],

    kind: 'read',

    inputSchema: emptyInputSchema,

    execute: async () => {
        return toolSuccess({
            courses: [
                'CSEN501',
                'CSEN502',
                'CSEN503',
            ],
        });
    },
});

async function run() {
    const provider = createLLMProvider();

    const tools = [
        scheduleTool,
        registeredCoursesTool,
    ];

    const providerTools = tools.map(tool => ({
        type: 'function',

        function: {
            name: tool.name,
            description: tool.description,
            parameters: getToolInputJsonSchema(tool),
        },
    }));

    const messages = [
        {
            role: 'system',

            content: [
                'You are Mochi, a university academic assistant.',
                'Use the available tools when answering academic questions.',
                'Never invent university records.',
                'Answer using the actual tool results.',
            ].join(' '),
        },
        {
            role: 'user',
            content: 'What classes do I have on Monday?',
        },
    ];

    // STEP 1: Allow the LLM to select a tool.

    const firstResult = await provider.complete({
        messages,
        tools: providerTools,
    });

    console.log('\n--- Step 1: LLM tool selection ---');
    console.log(firstResult.toolCalls);

    assert.equal(firstResult.toolCalls.length, 1);

    const selectedCall = firstResult.toolCalls[0];

    assert.equal(
        selectedCall.name,
        'get_my_schedule'
    );

    // STEP 2: Locate the selected tool.

    const selectedTool = tools.find(
        tool => tool.name === selectedCall.name
    );

    assert.ok(selectedTool);

    // STEP 3: Validate LLM-generated arguments.

    const args = selectedTool.inputSchema.parse(
        JSON.parse(selectedCall.arguments)
    );

    assert.equal(args.day, 'Monday');

    console.log('\n--- Step 2: Validated arguments ---');
    console.log(args);

    // STEP 4: Execute the selected tool.

    const toolResult = await selectedTool.execute(args);

    console.log('\n--- Step 3: Tool execution result ---');
    console.log(JSON.stringify(toolResult, null, 2));

    // STEP 5: Return the tool result to the LLM.

    messages.push({
        role: 'assistant',
        content: firstResult.content || null,

        tool_calls: [
            {
                id: selectedCall.id,
                type: 'function',

                function: {
                    name: selectedCall.name,
                    arguments: selectedCall.arguments,
                },
            },
        ],
    });

    messages.push({
        role: 'tool',
        tool_call_id: selectedCall.id,
        content: JSON.stringify(toolResult.data),
    });

    // STEP 6: Generate a grounded response.

    const finalResult = await provider.complete({
        messages,
    });

    console.log('\n--- Step 4: Final assistant response ---');
    console.log(finalResult.content);

    assert.equal(finalResult.finishReason, 'stop');

    assert.ok(
        finalResult.content.includes('CSEN501')
    );

    assert.ok(
        finalResult.content.includes('CSEN502')
    );

    console.log('\n--- Token usage ---');

    console.log({
        firstRequest: firstResult.usage,
        secondRequest: finalResult.usage,

        totalTokens:
            firstResult.usage.totalTokens
            + finalResult.usage.totalTokens,
    });

    console.log('\nNative function-calling test passed!');
}

run().catch(error => {
    console.error('\nFunction-calling test failed.');
    console.error(error.message);

    process.exitCode = 1;
});

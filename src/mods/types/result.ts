import { registerType } from "./types";
import type { IRNG } from "../../utils/rng";

export interface ResultValue {
  success: boolean;
  message: string;
}

export interface ResultValueConfig {
    successProbability?: number; // default 0.5
    messagePool?: string[]; 
}
registerType<ResultValue, ResultValueConfig>({
    id: 'result',
    label: 'Result',
    schema: [
        { name: 'success', type: 'boolean' },
        { name: 'message', type: 'string' }
    ],
    createDefaultValue: () => ({
        success: false,
        message: ''
    }),
    format: (result) => result.success ? `Success: ${result.message}` : `Failure: ${result.message}`,
    randomizer: {
        createDefaultConfig: () => ({
            successProbability: 0.5,
            messagePool: []
        }),
        randomize: (_current: ResultValue, config: ResultValueConfig, rng: IRNG): ResultValue => {
            const success = rng.random() < (config.successProbability ?? 0.5);
            const message = config.messagePool && config.messagePool.length > 0
                ? rng.randomChoice(config.messagePool)
                : '';
            return { success, message };
        }
    }

});

<?php


namespace App\Http\Controllers\Api;


use Illuminate\Http\Request;
use App\Http\Controllers\Controller;


class BaseController extends Controller
{
    /**
     * success response method.
     *
     * @return \Illuminate\Http\Response
     */
    public function sendResponse($result, $message)
    {
        $response = [
            'success' => true,
            'data'    => $result,
            'message' => $message,
        ];


        return response()->json($response, 200);
    }


    /**
     * return error response.
     *
     * @return \Illuminate\Http\JsonResponse
     */
    public function sendError($error, $errorMessages = [], $code = 422)
    {
        $errors = [];

        if ($errorMessages instanceof \Illuminate\Support\MessageBag || $errorMessages instanceof \Illuminate\Contracts\Support\MessageProvider) {
            $errors = $errorMessages->getMessages();
        } elseif (is_array($errorMessages) && !empty($errorMessages)) {
            $errors = $errorMessages;
        }

        $message = $error;
        if (empty($message) && !empty($errors)) {
            $first = reset($errors);
            $message = is_array($first) ? (string) reset($first) : (string) $first;
        }

        return \App\Support\ApiError::make(
            \App\Support\ApiError::codeForStatus((int) $code),
            (string) ($message ?: 'The request could not be completed.'),
            (int) $code,
            $errors
        );
    }
}

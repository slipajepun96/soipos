<?php

namespace App\Support;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Throwable;

/**
 * Turns an exception into a specific, readable message for toasts.
 * `$detailed` (signed-in staff) adds technical detail; customers get the plain reason only.
 */
class ErrorDescriber
{
    /** @return array{0:int,1:string} [status, message] */
    public static function describe(Throwable $e, bool $detailed): array
    {
        // Route model binding wraps "record not found" in a plain 404.
        if ($e instanceof HttpExceptionInterface && $e->getPrevious() instanceof ModelNotFoundException) {
            $e = $e->getPrevious();
        }

        return match (true) {
            $e instanceof TokenMismatchException => [419, __('Your session expired (security token mismatch). Refresh the page and try again.')],
            $e instanceof ModelNotFoundException => [404, __(':record not found. It may have been deleted.', ['record' => self::modelName($e->getModel())])],
            $e instanceof AuthorizationException => [403, __('You are not allowed to do that.').(self::custom($e->getMessage(), 'This action is unauthorized.') ? ' '.$e->getMessage() : '')],
            $e instanceof ThrottleRequestsException => [429, __('Too many attempts. Try again in :seconds seconds.', ['seconds' => $e->getHeaders()['Retry-After'] ?? 60])],
            $e instanceof PostTooLargeException => [413, __('The upload is too large. Use a smaller file (limit :size).', ['size' => ini_get('post_max_size')])],
            $e instanceof QueryException => [500, self::database($e, $detailed)],
            $e instanceof HttpExceptionInterface => [$e->getStatusCode(), self::http($e)],
            default => [500, $detailed
                ? class_basename($e).': '.($e->getMessage() ?: 'no message').(config('app.debug') ? ' ('.basename($e->getFile()).':'.$e->getLine().')' : '')
                : __('Unexpected server error. Please try again, or contact the shop if it keeps happening.')],
        };
    }

    private static function http(HttpExceptionInterface $e): string
    {
        $status = $e->getStatusCode();
        $custom = self::custom($e->getMessage(), '');

        return match ($status) {
            404 => $custom ?: __('Page or record not found. It may have been deleted or the link is wrong.'),
            403 => $custom ?: __('You are not allowed to do that.'),
            405 => __('This action is not allowed here (method not allowed). Refresh the page and try again.'),
            413 => __('The upload is too large. Use a smaller file.'),
            503 => __('The system is under maintenance. Try again in a few minutes.'),
            default => $custom ?: __('Request failed (HTTP :status).', ['status' => $status]),
        };
    }

    private static function database(QueryException $e, bool $detailed): string
    {
        $code = (int) ($e->errorInfo[1] ?? 0);
        $raw = $e->errorInfo[2] ?? $e->getMessage();

        $message = match ($code) {
            1062 => preg_match("/Duplicate entry '(.*)' for key '(?:[^.']*\.)?([^']+)'/", $raw, $m)
                ? __('Already exists: ":value" is already used for :field.', ['value' => $m[1], 'field' => self::keyName($m[2], $e->getSql())])
                : __('Already exists: a record with the same value is already saved.'),
            1451 => preg_match('/a foreign key constraint fails \(`[^`]+`\.`([^`]+)`/', $raw, $m)
                ? __('Cannot delete or change this record because :records still use it.', ['records' => self::words($m[1])])
                : __('Cannot delete or change this record because other records still use it.'),
            1452 => preg_match('/FOREIGN KEY \(`([^`]+)`\)/', $raw, $m)
                ? __('The selected :record does not exist any more. Refresh and choose again.', ['record' => self::words(Str::replace('_id', '', $m[1]))])
                : __('A linked record does not exist any more. Refresh and try again.'),
            1048 => preg_match("/Column '([^']+)'/", $raw, $m)
                ? __('Missing value: :field cannot be empty.', ['field' => self::words($m[1])])
                : __('A required value is missing.'),
            1406 => preg_match("/column '([^']+)'/", $raw, $m)
                ? __('Too long: the text for :field is longer than allowed.', ['field' => self::words($m[1])])
                : __('One of the values is too long.'),
            1264 => preg_match("/column '([^']+)'/", $raw, $m)
                ? __('Number too large for :field.', ['field' => self::words($m[1])])
                : __('One of the numbers is too large.'),
            1366, 1292 => preg_match("/column '([^']+)'/", $raw, $m)
                ? __('Invalid value for :field.', ['field' => self::words($m[1])])
                : __('One of the values has the wrong format.'),
            1205, 1213 => __('The database was busy with another save. Please try again.'),
            2002, 2006, 2013 => __('Cannot connect to the database. Check that the database server is running.'),
            default => null,
        };

        if ($message) {
            return 'Database: '.$message;
        }

        return $detailed
            ? 'Database error '.($e->errorInfo[0] ?? '').($code ? "/{$code}" : '').': '.Str::limit($raw, 200)
            : __('A database error stopped this. Please try again, or contact the shop.');
    }

    /** A column or table name as words; those in lang/ms/validation.php are translated. */
    private static function words(string $name): string
    {
        return __('validation.attributes')[$name] ?? Str::replace('_', ' ', $name);
    }

    /** preorder_sessions_public_token_unique -> "public token" */
    private static function keyName(string $key, string $sql): string
    {
        if (preg_match('/(?:into|update)\s+`?(\w+)`?/i', $sql, $t)) {
            $key = Str::after($key, $t[1].'_');
        }

        return self::words(preg_replace('/_(unique|index|primary)$/', '', $key));
    }

    private static function modelName(string $class): string
    {
        return Str::ucfirst(__(Str::snake(class_basename($class), ' ')));
    }

    private static function custom(string $message, string $default): ?string
    {
        return $message !== '' && $message !== $default ? $message : null;
    }
}
